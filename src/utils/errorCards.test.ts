import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { addErrorCards, ERROR_DECK_ID } from './errorCards';
import { todayLocalStr } from './localDate';

const translate = async (text: string) => `pt:${text}`;

beforeEach(async () => {
  await db.decks.clear();
  await db.notes.clear();
  await db.cards.clear();
});

describe('addErrorCards', () => {
  it('cria o card traduzido no baralho de erros, pronto para hoje', async () => {
    expect(await addErrorCards([{ front: 'though', context: 'Even though' }], 'karaoke', translate))
      .toEqual({ added: 1, rescheduled: 0, failed: 0 });
    const [card] = await db.cards.toArray();
    expect(card).toMatchObject({ deckId: ERROR_DECK_ID, front: 'though', back: 'pt:though', interval: 0, dueDate: todayLocalStr() });
    expect(card.tags).toEqual(['erro', 'karaoke']);
    expect(card.noteId).toBeDefined();
    expect(await db.decks.count()).toBe(1);
  });

  it('não repete palavras na mesma leva', async () => {
    const result = await addErrorCards([{ front: 'Give up' }, { front: 'give up ' }], 'exame', translate);
    expect(result.added).toBe(1);
  });

  it('antecipa o card existente em vez de duplicar', async () => {
    await db.cards.add({
      id: 'c', deckId: 'outro', front: '<b>Give up</b>', back: 'Desistir', context: '', interval: 30, ease: 2.5,
      repetitions: 4, lapses: 0, dueDate: '2999-01-01', createdAt: 1, updatedAt: 1
    });
    expect(await addErrorCards([{ front: 'give up' }], 'exame', translate)).toMatchObject({ added: 0, rescheduled: 1 });
    expect(await db.cards.count()).toBe(1);
    expect(await db.cards.get('c')).toMatchObject({ dueDate: todayLocalStr(), interval: 30 });
  });

  it('sem tradução, não cria card incompleto nem baralho vazio', async () => {
    const offline = async () => { throw new Error('offline'); };
    expect(await addErrorCards([{ front: 'xyz' }], 'karaoke', offline)).toMatchObject({ added: 0, failed: 1 });
    expect(await db.cards.count()).toBe(0);
    expect(await db.decks.count()).toBe(0);
  });

  it('escapa o texto digitado pelo usuário', async () => {
    await addErrorCards([{ front: 'a <b', back: 'x' }], 'conversacao', translate);
    expect((await db.cards.toArray())[0].front).toBe('a &lt;b');
  });
});
