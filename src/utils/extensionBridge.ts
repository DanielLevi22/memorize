import { liveQuery, type Subscription } from 'dexie';
import { db, deletionKey, miningDb } from '../db/db';
import type { Challenge, MediaRef, SceneRef, WatchSession } from '../types';
import {
  collectPhrases, dateStart, mergeSegments, phraseKey, rulesOn, watchMinutesByDay, computeProgress, type CapturedPhrase
} from './challenge';
import { getActiveChallenge, organizePhrases, savePhrase } from './challengePhrases';
import { saveSceneAudios, type ExtensionAudio } from './sceneAudio';
import { toLocalDateStr } from './localDate';
import { isValidMedia } from './watchTimer';

/** Metas e o que já foi feito hoje. A extensão só lê: mudar o desafio é sempre no app. */
export type ExtensionPlan = { active: false } | {
  active: true;
  paused: boolean;
  startAt: number;
  minMinutes: number;
  /** 0 = sem meta de frases. */
  phrasesPerDay: number;
  /** Meia-noite do dia a que `manualMinutes` e `phrasesToday` se referem. */
  dayStart: number;
  segments: { start: number; end: number }[];
  manualMinutes: number;
  phrasesToday: number;
  phraseKeys: string[];
}

export interface ExtensionPhrase {
  id: string;
  text: string;
  media: MediaRef;
  at: number;
  scene?: SceneRef;
}

export function buildExtensionPlan(
  challenge: Challenge | undefined, sessions: WatchSession[], phrases: CapturedPhrase[], now: number
): ExtensionPlan {
  if (!challenge) return { active: false };
  const today = toLocalDateStr(now);
  const rules = rulesOn(challenge, today);
  const progress = computeProgress(challenge, { sessions: [], phrases, reviewDays: [], practice: [] }, now);
  const dayStart = dateStart(today);
  return {
    active: true,
    paused: progress.paused,
    startAt: challenge.startAt,
    minMinutes: rules.minMinutes,
    phrasesPerDay: challenge.totalPhrases > 0 ? rules.phrasesPerDay : 0,
    dayStart,
    // Os períodos vão inteiros, e não somados, para a extensão descontar o que ela mesma já enviou
    segments: mergeSegments(sessions.flatMap(s => s.segments ?? []).filter(s => s.end > dayStart).map(s => ({ ...s }))),
    manualMinutes: watchMinutesByDay(sessions.filter(s => !s.segments), challenge.startAt, now).get(today) ?? 0,
    phrasesToday: progress.today.phrases,
    phraseKeys: [...new Set(phrases.filter(p => p.at >= challenge.startAt).map(p => phraseKey(p.text)))].filter(Boolean)
  };
}

/** A página não é um remetente confiável: só entra no banco o que tiver a forma esperada. */
function toSession(s: WatchSession): WatchSession | null {
  const segments = Array.isArray(s?.segments)
    ? s.segments.filter(x => Number.isFinite(x?.start) && Number.isFinite(x?.end) && x.end > x.start).map(({ start, end }) => ({ start, end }))
    : [];
  if (typeof s?.id !== 'string' || typeof s.title !== 'string' || segments.length === 0 || !isValidMedia(s)) return null;
  const media: MediaRef = s.kind === 'series' ? { title: s.title, kind: 'series', season: s.season, episode: s.episode } : { title: s.title, kind: 'movie' };
  return { ...media, id: s.id, place: 'computer', source: 'extension', segments, createdAt: segments[0].start, updatedAt: Number(s.updatedAt) || Date.now() };
}

/** Grava o que a extensão registrou. Receber o mesmo item de novo não muda nada. */
export async function receiveFromExtension(sessions: WatchSession[], phrases: ExtensionPhrase[]): Promise<{ newPhrases: number }> {
  for (const raw of sessions) {
    const session = toSession(raw);
    if (!session) continue;
    const saved = await db.watchSessions.get(session.id);
    // Um registro apagado pelo usuário não volta porque o vídeo continuou
    if (saved ? saved.updatedAt >= session.updatedAt : await db.deletions.get(deletionKey('watchSessions', session.id))) continue;
    await db.watchSessions.put(session);
  }

  let newPhrases = 0;
  for (const { id, text, media, at, scene } of phrases) {
    if (typeof id !== 'string' || typeof text !== 'string' || !text.trim() || !Number.isFinite(at) || typeof media?.title !== 'string' || !isValidMedia(media)) continue;
    const known = await miningDb.miningItems.get(id) || await db.minedSentences.get(id)
      || await miningDb.miningDeletions.get(id) || await db.deletions.get(deletionKey('minedSentences', id));
    if (known) continue;
    const validScene = typeof scene?.url === 'string' && scene.url.startsWith('https://') && Number.isFinite(scene.positionMs)
      ? { url: scene.url, positionMs: scene.positionMs } : undefined;
    await savePhrase(id, text, media, at, validScene);
    newPhrases++;
  }
  return { newPhrases };
}

const post = (message: object) => window.postMessage({ from: 'memorize-app', ...message }, location.origin);

async function readPlan(): Promise<ExtensionPlan> {
  const [challenge, sessions, mined, pending] = await Promise.all([
    getActiveChallenge(), db.watchSessions.toArray(), db.minedSentences.toArray(),
    miningDb.miningItems.where('status').equals('pending').toArray()
  ]);
  return buildExtensionPlan(challenge, sessions, collectPhrases(pending, mined), Date.now());
}

/** Frases que o usuário já tem, para a extensão não sugerir de novo o que ele estuda. */
export async function readKnownPhrases(): Promise<string[]> {
  const [cards, mined] = await Promise.all([db.cards.toArray(), db.minedSentences.toArray()]);
  const texts = [...cards.map(c => (c.front || '').replace(/<[^>]*>/g, ' ')), ...mined.map(s => s.originalText || '')];
  return [...new Set(texts.map(phraseKey))].filter(Boolean);
}

/** Liga o app à extensão do navegador, se ela estiver instalada. Devolve a função que desliga. */
export function startExtensionBridge(): () => void {
  let subscription: Subscription | undefined;

  const sendKnown = () => void readKnownPhrases().then(phrases => post({ type: 'known', phrases }), err => console.error('Extensão: frases não enviadas.', err));

  const receive = async ({ source, origin, data }: MessageEvent) => {
    if (source !== window || origin !== location.origin || data?.from !== 'memorize-extension' || data.type !== 'inbox') return;
    // Só quem tem a extensão paga o custo de acompanhar o banco
    if (!subscription) {
      subscription = liveQuery(readPlan).subscribe(plan => post({ type: 'plan', plan }), err => console.error('Extensão: metas não enviadas.', err));
      sendKnown();
    }
    const { sessions = [], phrases = [], audios = [] } = data;
    if (sessions.length === 0 && phrases.length === 0 && audios.length === 0) return;
    try {
      // Com duas abas abertas, as duas recebem; uma espera a outra para a frase não entrar duas vezes
      const { newPhrases } = await navigator.locks.request('memorize-extension', async () => {
        const received = await receiveFromExtension(sessions, phrases);
        await saveSceneAudios(audios);
        return received;
      });
      post({
        type: 'ack',
        sessions: sessions.map(({ id, updatedAt }: WatchSession) => ({ id, updatedAt })),
        phrases: phrases.map(({ id }: ExtensionPhrase) => id),
        audios: audios.map(({ id }: ExtensionAudio) => id)
      });
      if (newPhrases > 0) void organizePhrases();
    } catch (err) {
      // Sem confirmação, a extensão guarda e tenta de novo
      console.error('Extensão: falha ao gravar.', err);
    }
  };
  // Aba que ficou aberta de um dia para o outro
  const refresh = () => {
    if (!subscription) return;
    if (document.visibilityState === 'visible') void readPlan().then(plan => post({ type: 'plan', plan }));
    // Ao sair do app, talvez para assistir, a extensão fica com os cartões em dia
    else sendKnown();
  };

  window.addEventListener('message', receive);
  document.addEventListener('visibilitychange', refresh);
  post({ type: 'hello' });
  return () => {
    window.removeEventListener('message', receive);
    document.removeEventListener('visibilitychange', refresh);
    subscription?.unsubscribe();
  };
}
