import { db } from '../db/db';
import type { Card, DeckPreset } from '../types';
import { calculateNextReview } from './srs';

export type UndoReview = () => Promise<void>;

/** Grava a resposta de um card e devolve a função que a desfaz por completo. */
export async function recordReview(card: Card, rating: number, preset?: DeckPreset, duration?: number): Promise<UndoReview> {
  const nextFields = calculateNextReview(card, rating, preset);
  const revisionId = crypto.randomUUID();

  const before = await db.transaction('rw', db.cards, db.revisions, async () => {
    const current = await db.cards.get(card.id);
    const now = Date.now();
    await db.cards.update(card.id, { ...nextFields, updatedAt: now });
    await db.revisions.add({
      id: revisionId,
      cardId: card.id,
      timestamp: now,
      rating,
      ease: nextFields.ease,
      interval: nextFields.interval,
      wasNew: card.interval === 0,
      duration
    });
    return current;
  });

  return async () => {
    await db.transaction('rw', db.cards, db.revisions, async () => {
      if (before) {
        // Só o agendamento volta atrás: edições de texto feitas depois da resposta ficam.
        // Campos que não existiam antes voltam como undefined, e o Dexie os remove.
        const scheduling = Object.fromEntries(
          Object.keys(nextFields).map(key => [key, before[key as keyof Card]])
        );
        await db.cards.update(card.id, { ...scheduling, updatedAt: Date.now() });
      }
      await db.revisions.delete(revisionId);
    });
  };
}
