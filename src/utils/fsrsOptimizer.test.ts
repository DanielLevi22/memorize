import { describe, expect, it } from 'vitest';
import type { Revision } from '../types';
import { buildHistories, optimizeFsrsWeights } from './fsrsOptimizer';
import { FSRS_DEFAULT_WEIGHTS, fsrsNextState, type FsrsState } from './srs';

const DAY = 24 * 60 * 60 * 1000;
const START = new Date(2026, 0, 1, 12).getTime();

/** Gerador determinístico, para o teste não oscilar. */
const seededRandom = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/** Simula um aluno cuja memória segue `weights`, estudando nos intervalos padrão do app. */
const simulate = (weights: readonly number[], cards: number): Revision[] => {
  const random = seededRandom(7);
  const revisions: Revision[] = [];
  for (let c = 0; c < cards; c++) {
    let memory: FsrsState | null = null;
    let scheduler: FsrsState | null = null;
    let time = START;
    let elapsed = 0;
    for (let r = 0; r < 6; r++) {
      const recall: number = memory ? Math.pow(0.9, elapsed / memory.stability) : 1;
      const grade = memory ? (random() < recall ? 3 : 1) : 3;
      revisions.push({ id: `${c}-${r}`, cardId: `card-${c}`, timestamp: time, rating: grade, ease: 2.5, interval: 1, wasNew: r === 0 });
      memory = fsrsNextState(memory, grade, elapsed, weights);
      scheduler = fsrsNextState(scheduler, grade, elapsed);
      elapsed = Math.max(1, Math.round(scheduler.stability));
      time += elapsed * DAY;
    }
  }
  return revisions;
};

describe('optimizeFsrsWeights', () => {
  it('recusa históricos curtos', async () => {
    expect((await optimizeFsrsWeights(simulate(FSRS_DEFAULT_WEIGHTS, 10))).status).toBe('insufficient');
  });

  it('encontra pesos melhores para quem esquece mais rápido que o padrão', async () => {
    const forgetful = [...FSRS_DEFAULT_WEIGHTS];
    forgetful[2] = 0.7;
    forgetful[8] = 0.8;
    const result = await optimizeFsrsWeights(simulate(forgetful, 250));
    expect(result.status).toBe('optimized');
    if (result.status !== 'optimized') return;
    expect(result.weights).toHaveLength(17);
    expect(result.weights[2]).toBeLessThan(FSRS_DEFAULT_WEIGHTS[2]);
    expect(result.improvement).toBeGreaterThan(0.05);
  });

  it('não troca os pesos quando o padrão já descreve o aluno', async () => {
    const result = await optimizeFsrsWeights(simulate(FSRS_DEFAULT_WEIGHTS, 250));
    if (result.status === 'optimized') expect(result.improvement).toBeLessThan(0.03);
    else expect(result.status).toBe('no-improvement');
  });
});

describe('buildHistories', () => {
  const rev = (id: string, timestamp: number, wasNew: boolean): Revision =>
    ({ id, cardId: 'c', timestamp, rating: 3, ease: 2.5, interval: 1, wasNew });

  it('considera só a primeira resposta de cada dia', () => {
    const [steps] = buildHistories([rev('a', START, true), rev('b', START + 60_000, true), rev('c', START + 2 * DAY, false)]);
    expect(steps).toHaveLength(2);
    expect(steps[1].elapsedDays).toBe(2);
  });

  it('ignora cards cujo começo é desconhecido', () => {
    expect(buildHistories([rev('a', START, false), rev('b', START + DAY, false)])).toEqual([]);
  });
});
