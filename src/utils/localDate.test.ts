import { afterEach, describe, expect, it, vi } from 'vitest';
import { todayLocalStr, toLocalDateStr } from './localDate';
import { calculateNextReview } from './srs';
import type { Card } from '../types';
import { mergeStreaks } from './streak';

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe('datas locais', () => {
  it('às 22h30 no Brasil ainda é hoje, embora em UTC já seja amanhã', () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({ now: new Date('2026-12-13T01:30:00Z') });
    expect(todayLocalStr()).toBe('2026-12-12');

    const card = { interval: 0, ease: 2.5, repetitions: 0, lapses: 0 } as Card;
    expect(calculateNextReview(card, 3)).toMatchObject({ interval: 1, dueDate: '2026-12-13' });
  });

  it('completa mês e dia com zero', () => {
    expect(toLocalDateStr(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('mergeStreaks', () => {
  it('soma dias estudados em aparelhos diferentes', () => {
    const merged = mergeStreaks(
      { currentStreak: 1, lastStudyDate: '2026-12-10', history: ['2026-12-08', '2026-12-10'] },
      { currentStreak: 1, lastStudyDate: '2026-12-11', history: ['2026-12-09', '2026-12-11'] }
    );
    expect(merged).toMatchObject({ currentStreak: 4, lastStudyDate: '2026-12-11' });
  });
});
