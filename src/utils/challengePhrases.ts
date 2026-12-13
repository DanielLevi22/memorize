import { db, miningDb } from '../db/db';
import type { Card, Challenge, MediaRef, MinedSentence, MiningItem, Note, SceneRef, TextLine } from '../types';
import { episodeLabel, phraseKey } from './challenge';
import { translateSentences } from './readingProcessor';
import { syncNoteCards } from './siblings';

const slug = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

/** Desafio em andamento. Só pode haver um; se dois aparelhos criarem, vale o mais novo. */
export async function getActiveChallenge(): Promise<Challenge | undefined> {
  const active = await db.challenges.where('status').equals('active').sortBy('createdAt');
  // Sem `pop()`: o Dexie reaproveita esta lista em consultas ao vivo, e ela não pode ser alterada
  return active.at(-1);
}

/** Guarda a frase na hora, mesmo sem internet. Traduzir e organizar vem depois, em `filePendingPhrases`. */
export async function savePhrase(id: string, text: string, media: MediaRef, at: number, scene?: SceneRef) {
  await miningDb.miningItems.put({
    id,
    originalText: text.trim(),
    translation: '',
    explanation: '',
    source: 'text',
    status: 'pending',
    category: media.kind,
    theme: media.title,
    media,
    scene,
    createdAt: at,
    updatedAt: Date.now()
  });
}

/** Cria os cartões das frases no baralho do desafio. Frase que já está no baralho é ignorada. */
export async function addPhraseCards(
  deckId: string,
  phrases: { id: string; original: string; translated: string; context?: string; tags: string[] }[]
): Promise<number> {
  return db.transaction('rw', db.decks, db.notes, db.cards, async () => {
    if (!(await db.decks.get(deckId))) return 0;
    const existing = await db.notes.where('deckId').equals(deckId).toArray();
    const fronts = new Set(existing.map(n => phraseKey(n.fields[0] || '')));
    const notes: Note[] = [];
    const cards: Card[] = [];
    for (const { id, original, translated, context = '', tags } of phrases) {
      const key = phraseKey(original);
      if (!key || fronts.has(key)) continue;
      fronts.add(key);
      const now = Date.now();
      const note: Note = {
        id: `mined-${id}`, deckId, type: 'basic', fields: [original, translated], tags: tags.filter(Boolean), context,
        createdAt: now, updatedAt: now
      };
      notes.push(note);
      cards.push(...syncNoteCards(note, []).toAdd);
    }
    await db.notes.bulkPut(notes);
    await db.cards.bulkPut(cards);
    return notes.length;
  });
}

/**
 * Encontra ou cria a pasta da série (ou filme) e o texto do episódio.
 *
 * Os ids saem do título, então dois aparelhos que criem a mesma série chegam à mesma pasta em vez de
 * duas. Como o vínculo é o id, pasta e texto podem ser renomeados.
 */
async function resolveEpisodeText(media: MediaRef): Promise<string> {
  const key = slug(media.title);
  const now = Date.now();
  const collectionId = `media-${key}`;
  const sameTitle = (await db.readingCollections.toArray())
    .find(c => c.id === collectionId || slug(c.title) === key);
  if (!sameTitle) {
    await db.readingCollections.put({ id: collectionId, title: media.title, createdAt: now, updatedAt: now });
  }

  const label = episodeLabel(media);
  const textId = [collectionId, slug(label)].filter(Boolean).join('-');
  if (!(await db.texts.get(textId))) {
    await db.texts.put({
      id: textId,
      title: label || media.title,
      type: 'reading',
      showInReadings: true,
      fullTextOriginal: '',
      fullTextTranslated: '',
      lines: [],
      collectionId: sameTitle?.id ?? collectionId,
      category: media.kind,
      theme: media.title,
      createdAt: now,
      updatedAt: now
    });
  }
  return textId;
}

/** Acrescenta ao texto do episódio as frases guardadas que ainda não estão nele. */
async function completeText(textId: string, sentences: MinedSentence[]) {
  const text = await db.texts.get(textId);
  if (!text) return;
  const present = new Set(text.lines.flatMap(l => [l.id, phraseKey(l.original)]));
  const missing: TextLine[] = [];
  for (const s of [...sentences].sort((a, b) => (a.capturedAt ?? 0) - (b.capturedAt ?? 0))) {
    const key = phraseKey(s.originalText || '');
    if (s.removedFromText || !key || present.has(s.id) || present.has(key)) continue;
    present.add(key);
    missing.push({ id: s.id, original: s.originalText!, translated: s.translation || '', highlights: [], mastered: false });
  }
  if (missing.length === 0) return;
  const lines = [...text.lines, ...missing];
  await db.texts.update(textId, {
    lines,
    fullTextOriginal: lines.map(l => l.original).join('\n'),
    fullTextTranslated: lines.map(l => l.translated).join('\n'),
    updatedAt: Date.now()
  });
}

/**
 * Completa os textos dos episódios a partir das frases guardadas. A sincronização fica só com a versão
 * mais recente de cada texto; se dois aparelhos anotaram no mesmo episódio, as frases de um deles
 * sumiriam do texto.
 */
export async function completeEpisodeTexts() {
  await db.transaction('rw', db.texts, db.minedSentences, async () => {
    const byText = new Map<string, MinedSentence[]>();
    for (const s of await db.minedSentences.toArray()) {
      if (s.textId && s.media) byText.set(s.textId, [...(byText.get(s.textId) || []), s]);
    }
    for (const [textId, sentences] of byText) await completeText(textId, sentences);
  });
}

async function filePhrase(item: MiningItem, media: MediaRef, deckId?: string) {
  const original = (item.originalText || '').trim();
  const translated = item.translation || (await translateSentences([original]))[0].translated;
  // Sem tradução a frase espera na Mineração
  if (!translated) return;

  const now = Date.now();
  await db.transaction('rw', db.readingCollections, db.texts, db.minedSentences, async () => {
    const sentence: MinedSentence = {
      id: item.id, originalText: original, translation: translated, category: media.kind, theme: media.title,
      source: item.source, timestamp: now, capturedAt: item.createdAt, media, scene: item.scene,
      textId: await resolveEpisodeText(media), updatedAt: now
    };
    await db.minedSentences.put(sentence);
    await completeText(sentence.textId!, [sentence]);
  });
  if (deckId) {
    const label = episodeLabel(media);
    await addPhraseCards(deckId, [{
      id: item.id, original, translated, context: [media.title, label].filter(Boolean).join(', '),
      tags: [media.title, label]
    }]);
  }
  // Só sai da fila depois de tudo gravado: se algo falhar no meio, a próxima tentativa completa
  await miningDb.miningItems.delete(item.id);
  await miningDb.miningDeletions.put({ id: item.id, deletedAt: now });
}

let filing: Promise<void> | null = null;

async function fileAll() {
  const done = new Set<string>();
  const deckId = (await getActiveChallenge())?.deckId;
  // Relê a fila a cada volta: frases podem ser guardadas enquanto as outras são traduzidas
  for (;;) {
    const next = (await miningDb.miningItems.where('status').equals('pending').toArray())
      .filter(i => i.media && i.originalText?.trim() && !done.has(i.id))
      .sort((a, b) => a.createdAt - b.createdAt)[0];
    if (!next) return;
    done.add(next.id);
    await filePhrase(next, next.media!, deckId);
  }
}

/**
 * Traduz as frases com série ou filme definido e as leva para a Leitura e para o baralho do desafio.
 * Sem internet ou sem cota de tradução, o que faltar continua na fila e é tentado de novo depois.
 */
export function filePendingPhrases(): Promise<void> {
  filing ??= fileAll().finally(() => { filing = null; });
  return filing;
}

/** Leva as frases para a Leitura e o baralho. Sem internet elas esperam na fila, e a tela avisa. */
export async function organizePhrases() {
  try {
    await completeEpisodeTexts();
    await filePendingPhrases();
  } catch (err) {
    console.warn('Frases ficaram na fila de Mineração:', err);
  }
}
