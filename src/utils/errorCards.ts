import { db } from '../db/db';
import type { Note } from '../types';
import { todayLocalStr } from './localDate';
import { translateWithMyMemory } from './readingProcessor';
import { escapeHtml } from './sanitizeHtml';
import { syncNoteCards } from './siblings';

/** ID fixo: aparelhos diferentes alimentam o mesmo baralho ao sincronizar. */
export const ERROR_DECK_ID = 'memorize-error-deck';

export type ErrorSource = 'exame' | 'karaoke' | 'conversacao' | 'leitura';

/** Um erro a virar card, em texto puro. Sem `back`, a tradução é buscada automaticamente. */
export interface ErrorItem {
  front: string;
  back?: string;
  context?: string;
  explanation?: string;
}

export interface ErrorCardsResult {
  added: number;
  /** Já existiam e foram antecipados para revisão hoje. */
  rescheduled: number;
  /** Sem tradução disponível (ex.: offline ou limite diário da API). */
  failed: number;
}

const normalize = (text: string) =>
  text.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim().toLowerCase();

async function ensureErrorDeck() {
  if (await db.decks.get(ERROR_DECK_ID)) return;
  const now = Date.now();
  await db.decks.add({
    id: ERROR_DECK_ID,
    name: '🎯 Meus Erros',
    description: 'Criado a partir dos seus erros em exames, leituras, karaokê e conversação.',
    presetId: 'default-study-preset',
    createdAt: now,
    updatedAt: now
  });
}

/**
 * Transforma erros em revisão. Se a palavra já tem card em qualquer baralho, antecipa esse card
 * em vez de criar uma cópia.
 */
export async function addErrorCards(
  items: ErrorItem[],
  source: ErrorSource,
  translate: (text: string) => Promise<string> = translateWithMyMemory
): Promise<ErrorCardsResult> {
  const result: ErrorCardsResult = { added: 0, rescheduled: 0, failed: 0 };
  const today = todayLocalStr();

  const existing = new Map<string, string[]>();
  await db.cards.each(card => {
    const key = normalize(card.front);
    existing.set(key, [...(existing.get(key) ?? []), card.id]);
  });

  const seen = new Set<string>();
  for (const item of items) {
    const front = item.front.trim();
    const key = normalize(escapeHtml(front));
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const ids = existing.get(key);
    if (ids) {
      await db.cards.where('id').anyOf(ids).modify(card => {
        if (card.dueDate > today) card.dueDate = today;
        card.updatedAt = Date.now();
      });
      result.rescheduled++;
      continue;
    }

    let back = item.back?.trim();
    if (!back) back = (await translate(front).catch(() => '')).trim();
    if (!back) {
      result.failed++;
      continue;
    }

    const now = Date.now();
    const note: Note = {
      id: crypto.randomUUID(),
      deckId: ERROR_DECK_ID,
      type: 'basic',
      fields: [escapeHtml(front), escapeHtml(back)],
      tags: ['erro', source],
      context: escapeHtml(item.context ?? ''),
      explanation: escapeHtml(item.explanation ?? ''),
      createdAt: now,
      updatedAt: now
    };
    const { toAdd } = syncNoteCards(note, []);

    await db.transaction('rw', db.decks, db.notes, db.cards, async () => {
      await ensureErrorDeck();
      await db.notes.add(note);
      await db.cards.bulkAdd(toAdd);
    });
    result.added++;
  }

  return result;
}

/** Resumo do resultado para mostrar ao usuário. */
export function describeErrorCards({ added, rescheduled, failed }: ErrorCardsResult): string {
  const parts = [];
  if (added) parts.push(`${added} novo(s) em "Meus Erros"`);
  if (rescheduled) parts.push(`${rescheduled} já existente(s) antecipado(s) para hoje`);
  if (failed) parts.push(`${failed} sem tradução disponível agora`);
  return parts.length ? `Cards: ${parts.join(', ')}.` : 'Nenhum erro para salvar.';
}
