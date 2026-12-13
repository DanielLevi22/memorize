import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import '../../extensao/nucleo.js';
import { db, deletionKey, miningDb } from '../db/db';
import type { Challenge, WatchSession } from '../types';
import { phraseKey } from './challenge';
import { buildExtensionPlan, readKnownPhrases, receiveFromExtension, type ExtensionPhrase } from './extensionBridge';

type Segment = { start: number; end: number };
const core = (globalThis as any).MemorizeNucleo as {
  phraseKey: (text: string) => string;
  cleanSubtitle: (text: string) => string;
  minutesToday: (plan: object, sessions: { segments: Segment[] }[], now: number) => number;
  phrasesToday: (plan: object, phrases: { text: string; at: number }[], now: number) => number;
  extendSegments: (segments: Segment[], before: { at: number; positionMs: number }, now: number, positionMs: number) => void;
};

const at = (day: number, hour = 12, minute = 0) => new Date(2026, 0, day, hour, minute).getTime();
const challenge: Challenge = {
  id: 'c', name: 'Desafio', status: 'active', startDate: '2026-01-01', startAt: at(1, 0), days: 100, totalHours: 100,
  totalPhrases: 1000, rules: [{ from: '2026-01-01', minMinutes: 60, minimumDayMinutes: 10, phrasesPerDay: 10 }],
  weekdays: [0, 1, 2, 3, 4, 5, 6], consecutive: false, trackReviews: true, pauses: [], createdAt: 1, updatedAt: 1
};
const session = (over: Partial<WatchSession> = {}): WatchSession => ({
  id: 's', title: 'Bones', kind: 'series', season: 1, episode: 3, place: 'computer', source: 'extension',
  segments: [{ start: at(2, 10), end: at(2, 10, 30) }], createdAt: at(2, 10), updatedAt: 100, ...over
});
const phrase = (over: Partial<ExtensionPhrase> = {}): ExtensionPhrase => ({
  id: 'p', text: "We'll find it.", media: { title: 'Bones', kind: 'series', season: 1, episode: 3 }, at: at(2),
  scene: { url: 'https://www.netflix.com/watch/1', positionMs: 5000 }, ...over
});

describe('contas da extensão', () => {
  it('compara frases do mesmo jeito que o app', () => {
    for (const text of ['We’ll find it!', "  WE'LL   find it", 'Olá, “mundo”…', '3 p.m. — ok']) {
      expect(core.phraseKey(text)).toBe(phraseKey(text));
    }
  });

  it('tira da legenda o que não é fala', () => {
    expect(core.cleanSubtitle('[phone rings] - Hello? - It\'s me.')).toBe("Hello? It's me.");
    expect(core.cleanSubtitle('♪ Let it be ♪')).toBe('Let it be');
    expect(core.cleanSubtitle('A well-known fact')).toBe('A well-known fact');
  });

  it('soma app e extensão sem contar o mesmo período duas vezes', () => {
    const tv = session({ id: 'tv', segments: [{ start: at(1, 23, 50), end: at(2, 0, 10) }] });
    const manual = session({ id: 'm', segments: undefined, date: '2026-01-02', minutes: 15 });
    const plan = buildExtensionPlan(challenge, [tv, manual, session()], [], at(2, 12));
    expect(core.minutesToday(plan, [], at(2, 12))).toBe(55);
    // A extensão ainda tem a sessão que o app já recebeu, agora 5 minutos maior
    const growing = { segments: [{ start: at(2, 10), end: at(2, 10, 35) }] };
    expect(core.minutesToday(plan, [growing], at(2, 12))).toBe(60);
    // No dia seguinte, com metas antigas, começa do zero
    expect(core.minutesToday(plan, [growing], at(3, 12))).toBe(0);
  });

  it('conta frases novas e ignora as repetidas', () => {
    const plan = buildExtensionPlan(challenge, [], [{ id: '1', text: 'That was close.', at: at(1) }, { id: '2', text: 'Not an option', at: at(2) }], at(2, 13));
    const waiting = [{ text: 'that was close', at: at(2) }, { text: 'Run!', at: at(2) }, { text: 'run', at: at(2) }];
    expect(core.phrasesToday(plan, waiting, at(2, 13))).toBe(2);
  });

  it('intervalo longo só conta se o vídeo andou junto', () => {
    const segments: Segment[] = [];
    core.extendSegments(segments, { at: 0, positionMs: 0 }, 500, 500);
    core.extendSegments(segments, { at: 500, positionMs: 500 }, 60_500, 60_500);
    expect(segments).toEqual([{ start: 0, end: 60_500 }]);
    core.extendSegments(segments, { at: 60_500, positionMs: 60_500 }, 8_000_000, 61_000);
    expect(segments).toEqual([{ start: 0, end: 60_500 }]);
  });
});

describe('readKnownPhrases', () => {
  it('junta cartões e frases guardadas, sem formatação nem repetição', async () => {
    await db.cards.bulkPut([{ id: '1', front: 'I <b>gave up</b>.' }, { id: '2', front: 'I gave up!' }] as never[]);
    await db.minedSentences.put({ id: '3', originalText: 'That was close.', translation: '', timestamp: 1 } as never);
    expect(await readKnownPhrases()).toEqual(['i gave up', 'that was close']);
    await db.cards.clear();
  });
});

describe('receiveFromExtension', () => {
  beforeEach(async () => {
    await Promise.all([db.watchSessions.clear(), db.deletions.clear(), db.minedSentences.clear(), miningDb.miningItems.clear(), miningDb.miningDeletions.clear()]);
  });

  it('atualiza a sessão que cresceu e ignora a versão antiga', async () => {
    await receiveFromExtension([session()], []);
    await receiveFromExtension([session({ updatedAt: 200, segments: [{ start: at(2, 10), end: at(2, 11) }] })], []);
    await receiveFromExtension([session()], []);
    expect(await db.watchSessions.toArray()).toMatchObject([{ id: 's', updatedAt: 200, segments: [{ end: at(2, 11) }] }]);
  });

  it('não traz de volta uma sessão apagada', async () => {
    await receiveFromExtension([session()], []);
    await db.watchSessions.delete('s');
    await expect.poll(() => db.deletions.get(deletionKey('watchSessions', 's'))).toBeTruthy();
    await receiveFromExtension([session({ updatedAt: 300 })], []);
    expect(await db.watchSessions.count()).toBe(0);
  });

  it('guarda a frase uma vez, com a cena, mesmo depois de ela sair da fila', async () => {
    expect(await receiveFromExtension([], [phrase()])).toEqual({ newPhrases: 1 });
    expect(await miningDb.miningItems.get('p')).toMatchObject({ createdAt: at(2), scene: { positionMs: 5000 } });
    expect(await receiveFromExtension([], [phrase()])).toEqual({ newPhrases: 0 });
    await miningDb.miningItems.delete('p');
    await miningDb.miningDeletions.put({ id: 'p', deletedAt: 1 });
    expect(await receiveFromExtension([], [phrase()])).toEqual({ newPhrases: 0 });
  });

  it('descarta o que vier fora do formato', async () => {
    const bad = [{ id: 'x' }, session({ id: 'y', segments: [] }), session({ id: 'z', title: ' ' })] as WatchSession[];
    expect(await receiveFromExtension(bad, [phrase({ text: ' ' }), phrase({ at: NaN })])).toEqual({ newPhrases: 0 });
    expect(await db.watchSessions.count()).toBe(0);
    await receiveFromExtension([], [phrase({ scene: { url: 'javascript:alert(1)', positionMs: 1 } })]);
    expect((await miningDb.miningItems.get('p'))!.scene).toBeUndefined();
  });
});
