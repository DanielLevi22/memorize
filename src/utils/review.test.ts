import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, defaultPreset } from '../db/db';
import type { Card } from '../types';
import { recordReview } from './review';

const card: Card = {
  id: 'c1', deckId: 'd1', front: 'get over', back: 'superar', context: '',
  interval: 0, ease: 2.5, repetitions: 0, lapses: 0, dueDate: '2026-01-01', createdAt: 1, updatedAt: 1
};

beforeEach(async () => {
  await db.cards.clear();
  await db.revisions.clear();
  await db.cards.add(card);
});

describe('recordReview', () => {
  for (const fsrsEnabled of [false, true]) {
    it(`desfaz a resposta por completo (${fsrsEnabled ? 'FSRS' : 'SM-2'})`, async () => {
      const undo = await recordReview(card, 4, { ...defaultPreset, fsrsEnabled }, 3);
      expect(await db.revisions.count()).toBe(1);
      expect((await db.cards.get('c1'))!.dueDate).not.toBe(card.dueDate);

      await undo();
      const restored = (await db.cards.get('c1'))!;
      expect({ ...restored, updatedAt: card.updatedAt }).toEqual(card);
      expect(restored.updatedAt).toBeGreaterThan(card.updatedAt);
      expect(await db.revisions.count()).toBe(0);
    });
  }

  it('mantém o texto editado depois da resposta', async () => {
    const undo = await recordReview(card, 3, defaultPreset);
    await db.cards.update('c1', { back: 'recuperar-se' });
    await undo();
    expect((await db.cards.get('c1'))!.back).toBe('recuperar-se');
  });
});
