import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, miningDb } from '../db/db';
import type { Challenge, MediaRef } from '../types';
import { completeEpisodeTexts, filePendingPhrases, savePhrase } from './challengePhrases';

const translate = vi.hoisted(() => vi.fn());
vi.mock('./readingProcessor', () => ({ translateSentences: translate }));

const e1: MediaRef = { title: 'The Blacklist', kind: 'series', season: 1, episode: 1 };
const e2: MediaRef = { ...e1, episode: 2 };

beforeEach(async () => {
  for (const table of [db.challenges, db.decks, db.notes, db.cards, db.texts, db.readingCollections, db.minedSentences]) await table.clear();
  await miningDb.miningItems.clear();
  await miningDb.miningDeletions.clear();
  await db.decks.add({ id: 'd', name: 'Desafio', description: '', createdAt: 1, updatedAt: 1 });
  await db.challenges.add({ id: 'c', status: 'active', deckId: 'd', createdAt: 1 } as Challenge);
  translate.mockReset();
  translate.mockImplementation(async ([original]: string[]) => [{ original, translated: `pt: ${original}` }]);
});

describe('frases do desafio', () => {
  it('a série vira pasta, o episódio vira texto e a frase vira cartão com etiqueta', async () => {
    await savePhrase('1', 'That was close.', e1, 10);
    await savePhrase('2', 'I am in.', e2, 20);
    await filePendingPhrases();

    expect((await db.readingCollections.toArray()).map(c => c.title)).toEqual(['The Blacklist']);
    expect((await db.texts.toArray()).map(t => [t.title, t.lines.length]).sort()).toEqual([['T1 E1', 1], ['T1 E2', 1]]);
    const note = await db.notes.get('mined-1');
    expect(note?.tags).toEqual(['The Blacklist', 'T1 E1']);
    expect(note?.fields).toEqual(['That was close.', 'pt: That was close.']);
    expect(await db.cards.count()).toBe(2);
    expect((await db.minedSentences.get('1'))?.capturedAt).toBe(10);
    expect(await miningDb.miningItems.count()).toBe(0);
  });

  it('usa a pasta que o usuário já tinha com o mesmo nome', async () => {
    await db.readingCollections.add({ id: 'minha', title: 'the blacklist', createdAt: 1, updatedAt: 1 });
    await savePhrase('1', 'That was close.', e1, 10);
    await filePendingPhrases();
    expect(await db.readingCollections.count()).toBe(1);
    expect((await db.texts.toArray())[0].collectionId).toBe('minha');
  });

  it('frase repetida em outro episódio aparece nos dois textos, com um cartão só', async () => {
    await savePhrase('1', 'That was close.', e1, 10);
    await savePhrase('2', 'that was close', e2, 20);
    await filePendingPhrases();
    expect((await db.texts.toArray()).map(t => t.lines.length)).toEqual([1, 1]);
    expect(await db.cards.count()).toBe(1);
  });

  it('sem tradução, a frase espera na fila e entra na próxima tentativa', async () => {
    translate.mockRejectedValueOnce(new Error('sem internet'));
    await savePhrase('1', 'That was close.', e1, 10);
    await expect(filePendingPhrases()).rejects.toThrow('sem internet');
    expect(await miningDb.miningItems.count()).toBe(1);
    expect(await db.texts.count()).toBe(0);
    await filePendingPhrases();
    expect(await miningDb.miningItems.count()).toBe(0);
    expect(await db.cards.count()).toBe(1);
  });

  it('recupera a frase que a sincronização perdeu no texto, mas não a que o usuário apagou', async () => {
    await savePhrase('1', 'That was close.', e1, 10);
    await savePhrase('2', 'I am in.', e1, 20);
    await filePendingPhrases();
    const [text] = await db.texts.toArray();
    await db.texts.update(text.id, { lines: [] });
    await db.minedSentences.update('2', { removedFromText: true });
    await completeEpisodeTexts();
    expect((await db.texts.get(text.id))?.lines.map(l => l.original)).toEqual(['That was close.']);
  });
});
