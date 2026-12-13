import { describe, expect, it } from 'vitest';
import type { Challenge, ChallengeGoal, WatchSession } from '../types';
import { computeProgress, type ChallengeRecords, type PracticeEntry } from './challenge';
import { attentionPoints, lastWeekSummary, milestonesOf } from './challengeInsights';

// 4 de janeiro de 2026 é domingo
const at = (day: number, hour = 12) => new Date(2026, 0, day, hour).getTime();
const date = (day: number) => `2026-01-${String(day).padStart(2, '0')}`;

const challenge = (over: Partial<Challenge> = {}): Challenge => ({
  id: 'c', name: 'Desafio', status: 'active', startDate: date(4), startAt: at(4, 0), days: 100, totalHours: 100,
  totalPhrases: 1000, rules: [{ from: date(4), minMinutes: 60, minimumDayMinutes: 10, phrasesPerDay: 2 }],
  weekdays: [0, 1, 2, 3, 4, 5, 6], consecutive: false, trackReviews: true, pauses: [], createdAt: 1, updatedAt: 1, ...over
});
const watched = (day: number, minutes = 60): WatchSession => ({
  id: `w${day}`, title: 'Show', kind: 'movie', place: 'tv', source: 'manual', date: date(day), minutes, createdAt: at(day), updatedAt: 1
});
const phrase = (day: number, n: number) => ({ id: `${day}-${n}`, text: `phrase ${day} ${n}`, at: at(day) });
const progress = (c: Challenge, records: Partial<ChallengeRecords>, now: number) =>
  computeProgress(c, { sessions: [], phrases: [], reviewDays: [], practice: [], ...records }, now);
const ids = (c: Challenge, records: Partial<ChallengeRecords>, now: number, reviews = 0) =>
  attentionPoints(c, progress(c, records, now), reviews).map(p => p.id);

const perfect = (days: number[]) => ({
  sessions: days.map(d => watched(d)),
  phrases: days.flatMap(d => [phrase(d, 1), phrase(d, 2)]),
  reviewDays: days.map(d => ({ id: date(d), timestamp: at(d) }))
});

describe('pontos de atenção', () => {
  it('não avisa nada quando tudo está em dia', () => {
    expect(ids(challenge(), perfect([4, 5, 6]), at(7), 60)).toEqual([]);
  });

  it('avisa quando as revisões passam do limite escolhido', () => {
    expect(ids(challenge(), perfect([4, 5, 6]), at(7), 61)).toEqual(['reviews']);
    const off = challenge({ alerts: { reviewsOver: 0, pace: true, weekly: true } });
    expect(ids(off, perfect([4, 5, 6]), at(7), 500)).toEqual([]);
  });

  it('avisa do atraso nas frases e dos dias que não contaram', () => {
    const records = { sessions: [watched(4)], phrases: [phrase(4, 1), phrase(4, 2)] };
    expect(ids(challenge(), records, at(7))).toEqual(['phrases', 'days']);
    expect(ids(challenge({ alerts: { reviewsOver: 60, pace: false, weekly: true } }), records, at(7))).toEqual([]);
  });

  it('avisa das horas só quando a média necessária passa do plano', () => {
    const c = challenge({ totalPhrases: 0, days: 10, totalHours: 20 });
    expect(ids(c, { sessions: [4, 5, 6].map(d => watched(d, 120)) }, at(7))).toEqual([]);
    expect(ids(c, { sessions: [4, 5, 6].map(d => watched(d, 60)) }, at(7))).toEqual(['hours']);
  });

  it('não avisa durante a pausa', () => {
    expect(ids(challenge({ pauses: [{ from: at(6) }] }), {}, at(10), 500)).toEqual([]);
  });
});

describe('resumo da semana', () => {
  it('resume de domingo a sábado e separa o que foi bem do que pede atenção', () => {
    const c = challenge();
    const { sessions, phrases, reviewDays } = perfect([4, 5, 6, 7, 8]);
    const week = lastWeekSummary(c, progress(c, { sessions: [...sessions, watched(9, 10)], phrases, reviewDays }, at(11)))!;
    expect([week.from, week.to]).toEqual([date(4), date(10)]);
    expect([week.won, week.planned, week.minutes, week.phrases, week.phrasesGoal]).toEqual([5, 7, 310, 10, 14]);
    expect(week.days.map(d => d.status)).toEqual(['won', 'won', 'won', 'won', 'won', 'minimum', 'missed']);
    expect(week.good).toEqual(['Em 1 dia difícil você fez o mínimo e manteve a sequência.']);
    expect(week.attention).toEqual(['1 dia ficou sem o tempo combinado.', 'Foram 10 frases de 14.', 'As revisões foram zeradas em 5 de 7 dias.']);
  });

  it('não cobra dias fora do plano nem em pausa', () => {
    const c = challenge({ weekdays: [1, 2, 3, 4, 5], pauses: [{ from: at(8, 0), to: at(10, 0) }] });
    const week = lastWeekSummary(c, progress(c, perfect([5, 6, 7]), at(12)))!;
    expect(week.days.map(d => d.status)).toEqual(['off', 'won', 'won', 'won', 'paused', 'paused', 'off']);
    expect([week.won, week.planned]).toEqual([3, 3]);
  });

  it('só existe depois da primeira semana fechada', () => {
    const c = challenge();
    expect(lastWeekSummary(c, progress(c, {}, at(10)))).toBeNull();
    expect(lastWeekSummary(c, progress(c, {}, at(11)))).not.toBeNull();
  });
});

it('divide os marcos pelos dias do desafio', () => {
  const milestones = ['Jantar', '', '', 'Viagem'];
  expect(milestonesOf(challenge({ milestones })).map(m => m.day)).toEqual([25, 50, 75, 100]);
  expect(milestonesOf(challenge({ milestones, days: 30 })).map(m => m.day)).toEqual([8, 15, 23, 30]);
  expect(milestonesOf(challenge())).toEqual([]);
});

describe('outras metas no resumo da semana', () => {
  const goals: ChallengeGoal[] = [{ kind: 'shadowing', amount: 5, period: 'day' }, { kind: 'trail', amount: 2, period: 'week' }];
  const withGoals = () => {
    const c = challenge();
    return { ...c, rules: [{ ...c.rules[0], goals }] };
  };

  it('conta os dias da meta diária e o total da semanal', () => {
    const practice = [4, 5, 6].map((d): PracticeEntry => ({ kind: 'shadowing', amount: 5, at: at(d) }));
    const c = withGoals();
    const week = lastWeekSummary(c, progress(c, { practice }, at(11)))!;
    expect(week.attention).toContain('Shadowing: meta cumprida em 3 de 7 dias.');
    expect(week.attention).toContain('Textos da Trilha: 0 de 2 textos na semana.');
    const done = lastWeekSummary(c, progress(c, { practice: [{ kind: 'trail', amount: 2, at: at(9) }] }, at(11)))!;
    expect(done.good).toContain('Textos da Trilha: 2 textos, meta da semana cumprida.');
  });
});
