import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/db';
import type { Revision } from '../types';
import { loadPractice } from './challengeGoals';
import { logPractice, setPracticeDone } from './practiceLog';

// Cada teste usa outro dia, para não continuar o registro aberto pelo anterior
let day = 0;
const at = (hour: number, minute = 0) => new Date(2026, 5, day, hour, minute).getTime();
const clock = (hour: number, minute = 0) => vi.spyOn(Date, 'now').mockReturnValue(at(hour, minute));

beforeEach(async () => {
  day++;
  await Promise.all([db.practiceLogs.clear(), db.revisions.clear(), db.cefrExamAttempts.clear()]);
});
afterEach(() => { vi.restoreAllMocks(); });

const logs = async () => (await db.practiceLogs.orderBy('timestamp').toArray()).map(l => [l.kind, l.amount, l.timestamp]);

describe('logPractice', () => {
  it('soma práticas próximas em um registro e abre outro depois', async () => {
    clock(10);
    await Promise.all([logPractice('shadowing', 1, 'a'), logPractice('shadowing', 1, 'b')]);
    clock(10, 4);
    await logPractice('shadowing', 1, 'c');
    clock(10, 6);
    await logPractice('shadowing', 1, 'd');
    expect(await logs()).toEqual([['shadowing', 3, at(10)], ['shadowing', 1, at(10, 6)]]);
  });

  it('conta uma vez quando a mesma frase é repetida em seguida', async () => {
    clock(10);
    for (const line of ['a', 'a', 'b', 'a']) await logPractice('shadowing', 1, line);
    await logPractice('conversation');
    await logPractice('conversation');
    expect((await logs()).map(([kind, amount]) => [kind, amount]).sort()).toEqual([['conversation', 2], ['shadowing', 3]]);
  });

  it('não junta práticas de dias diferentes', async () => {
    clock(23, 58);
    await logPractice('reading', 2);
    clock(24, 1);
    await logPractice('reading', 1);
    expect(await logs()).toEqual([['reading', 2, at(23, 58)], ['reading', 1, at(24, 1)]]);
    day++;
  });

  it('continua contando depois de o banco ser restaurado', async () => {
    clock(10);
    await logPractice('writing', 1, 'a');
    await db.practiceLogs.clear();
    await logPractice('writing', 1, 'b');
    expect(await logs()).toEqual([['writing', 1, at(10)]]);
  });
});

it('desmarcar uma frase dominada retira da conta', async () => {
  await setPracticeDone('mastered', 'l1', true);
  await setPracticeDone('mastered', 'l2', true);
  await setPracticeDone('mastered', 'l1', false);
  expect((await db.practiceLogs.toArray()).map(l => l.id)).toEqual(['mastered:l2']);
});

it('cartão novo conta só na primeira revisão da vida dele', async () => {
  const revision = (id: string, cardId: string, hour: number, wasNew: boolean): Revision =>
    ({ id, cardId, timestamp: at(hour), rating: 3, ease: 2.5, interval: 1, wasNew });
  await db.revisions.bulkAdd([
    revision('1', 'novo', 10, true), revision('2', 'novo', 11, true),
    revision('3', 'antigo', 5, true), revision('4', 'antigo', 12, true),
    revision('5', 'importado', 10, false)
  ]);
  expect(await loadPractice(at(8))).toEqual([{ kind: 'newCards', amount: 1, at: at(10) }]);
});
