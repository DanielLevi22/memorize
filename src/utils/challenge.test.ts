import { describe, expect, it } from 'vitest';
import type { Challenge, ChallengeGoal, GoalKind, WatchSession } from '../types';
import { collectPhrases, computeProgress, formatMinutes, withNewRules, type ChallengeRecords } from './challenge';
import { adjustTimer, elapsedMs, fitSegments, isForgotten, pauseTimer, resumeTimer, startTimer, timerToSession } from './watchTimer';

const at = (day: number, hour = 12, minute = 0) => new Date(2026, 0, day, hour, minute).getTime();
const date = (day: number) => `2026-01-${String(day).padStart(2, '0')}`;

const challenge = (over: Partial<Challenge> = {}): Challenge => ({
  id: 'c', name: 'Desafio', status: 'active', startDate: date(1), startAt: at(1, 0), days: 100, totalHours: 100,
  totalPhrases: 1000, rules: [{ from: date(1), minMinutes: 60, minimumDayMinutes: 10, phrasesPerDay: 10 }],
  weekdays: [0, 1, 2, 3, 4, 5, 6], consecutive: false, trackReviews: true, pauses: [], createdAt: 1, updatedAt: 1, ...over
});

const timed = (start: number, end: number): WatchSession => ({
  id: `${start}`, title: 'The Blacklist', kind: 'series', season: 1, episode: 1, place: 'tv', source: 'timer',
  segments: [{ start, end }], createdAt: start, updatedAt: end
});
const manual = (day: number, minutes: number): WatchSession => ({
  id: `m${day}-${minutes}`, title: 'Filme', kind: 'movie', place: 'tv', source: 'manual', date: date(day), minutes,
  createdAt: at(day), updatedAt: at(day)
});
const progress = (c: Challenge, records: Partial<ChallengeRecords>, now: number) =>
  computeProgress(c, { sessions: [], phrases: [], reviewDays: [], practice: [], ...records }, now);

describe('tempo assistido', () => {
  it('conta um dia por vez, mesmo com várias horas, e soma todas as horas', () => {
    const p = progress(challenge(), { sessions: [manual(1, 180), manual(2, 59)] }, at(2));
    expect(p.watchDays).toBe(1);
    expect(p.watchMinutes).toBe(239);
  });

  it('divide entre os dois dias a sessão que passa da meia-noite', () => {
    const p = progress(challenge(), { sessions: [timed(at(1, 23), at(2, 1, 30))] }, at(2));
    expect(p.minutesByDay.get(date(1))).toBe(60);
    expect(p.minutesByDay.get(date(2))).toBe(90);
    expect(p.watchDays).toBe(2);
  });

  it('conta uma vez só os períodos que se sobrepõem', () => {
    const p = progress(challenge(), { sessions: [timed(at(1, 10), at(1, 11)), timed(at(1, 10, 30), at(1, 11, 30))] }, at(1, 12));
    expect(p.today.minutes).toBe(90);
  });

  it('dia perdido não apaga nada e só adia o final', () => {
    const c = challenge({ days: 5 });
    expect(progress(c, { sessions: [manual(1, 60)] }, at(1)).expectedEnd).toBe(date(5));
    const p = progress(c, { sessions: [manual(1, 60)] }, at(3));
    expect(p.watchDays).toBe(1);
    expect(p.expectedEnd).toBe(date(6));
  });

  it('só zera os dias quando o desafio exige dias seguidos', () => {
    const sessions = [manual(1, 60), manual(2, 60), manual(4, 60)];
    expect(progress(challenge(), { sessions }, at(4)).watchDays).toBe(3);
    expect(progress(challenge({ consecutive: true }), { sessions }, at(4)).watchDays).toBe(1);
  });

  it('não perde os dias já completos enquanto faltam frases', () => {
    const c = challenge({ consecutive: true, days: 2, totalHours: 2 });
    const p = progress(c, { sessions: [manual(1, 60), manual(2, 60)] }, at(6));
    expect(p.watchDone).toBe(true);
    expect(p.complete).toBe(false);
  });

  it('o dia mínimo mantém a sequência, mas não é um dia completo', () => {
    const p = progress(challenge(), { sessions: [manual(1, 60), manual(2, 10), manual(3, 60)] }, at(4));
    expect(p.streak).toBe(3);
    expect(p.watchDays).toBe(2);
  });

  it('não cobra os dias fora do plano', () => {
    // 3 e 4 de janeiro de 2026 são sábado e domingo
    const c = challenge({ weekdays: [1, 2, 3, 4, 5], days: 3 });
    const p = progress(c, { sessions: [manual(1, 60), manual(2, 60)] }, at(5, 8));
    expect(p.streak).toBe(2);
    expect(p.expectedEnd).toBe(date(5));
  });

  it('a pausa não quebra a sequência e adia a data final', () => {
    const c = challenge({ days: 4, pauses: [{ from: at(2, 9), to: at(5, 9) }] });
    const p = progress(c, { sessions: [manual(1, 60)] }, at(5, 10));
    expect(p.streak).toBe(1);
    expect(p.dayNumber).toBe(3);
    expect(p.expectedEnd).toBe(date(7));
    expect(progress({ ...c, pauses: [{ from: at(2, 9) }] }, {}, at(3)).expectedEnd).toBeUndefined();
  });

  it('pausar e retomar no mesmo dia não tira o dia do desafio', () => {
    const c = challenge({ pauses: [{ from: at(1, 9), to: at(1, 10) }] });
    expect(progress(c, {}, at(1, 11)).dayNumber).toBe(1);
  });

  it('ao recomeçar no meio do dia, ignora o que veio antes', () => {
    const c = challenge({ startAt: at(1, 15) });
    const p = progress(c, { sessions: [timed(at(1, 14, 30), at(1, 15, 30)), manual(1, 60)], phrases: [{ id: 'a', text: 'Hi', at: at(1, 14) }] }, at(1, 16));
    expect(p.today.minutes).toBe(30);
    expect(p.phrases).toBe(0);
  });

  it('soma o que já tinha sido feito antes', () => {
    const p = progress(challenge({ initial: { days: 10, hours: 12, phrases: 80 } }), { sessions: [manual(1, 60)] }, at(1));
    expect([p.watchDays, p.watchMinutes, p.phrases]).toEqual([11, 780, 80]);
  });

  it('antes do início não conta nenhum dia', () => {
    const p = progress(challenge({ startDate: date(10), startAt: at(10, 0), days: 2 }), {}, at(5));
    expect(p.dayNumber).toBe(0);
    expect(p.expectedEnd).toBe(date(11));
  });
});

describe('edição do plano', () => {
  const changes = { minMinutes: 90, minimumDayMinutes: 10, phrasesPerDay: 10 };

  it('vale de hoje em diante e preserva os dias já conquistados', () => {
    const base = challenge();
    const edited = { ...base, rules: withNewRules(base, changes, date(3), false) };
    const p = progress(edited, { sessions: [manual(1, 60), manual(2, 60), manual(3, 60)] }, at(3));
    expect(p.watchDays).toBe(2);
    expect(p.today.rules.minMinutes).toBe(90);
  });

  it('começa amanhã quando hoje já valeu', () => {
    expect(withNewRules(challenge(), changes, date(3), true).at(-1)?.from).toBe(date(4));
  });

  it('editar duas vezes no mesmo dia deixa uma regra só', () => {
    const once = { ...challenge(), rules: withNewRules(challenge(), changes, date(3), false) };
    expect(withNewRules(once, { ...changes, minMinutes: 45 }, date(3), false)).toHaveLength(2);
  });
});

describe('frases', () => {
  it('conta no dia em que foi guardada, sem repetir a mesma frase', () => {
    const phrases = collectPhrases(
      [
        { id: 'p', originalText: 'That was close.', source: 'text', status: 'pending', createdAt: at(2), updatedAt: 1 },
        { id: 'foto', source: 'photo', status: 'pending', createdAt: at(2), updatedAt: 1 }
      ],
      [
        { id: 'a', originalText: 'that was close', source: 'text', timestamp: at(2), capturedAt: at(1) },
        { id: 'b', originalText: 'I am in.', source: 'text', timestamp: at(2) }
      ]
    );
    const p = progress(challenge(), { phrases }, at(2));
    expect(p.phrases).toBe(3);
    expect(p.today.phrases).toBe(2);
    expect(p.phrasesBehind).toBe(7);
  });

  it('não conta durante a pausa', () => {
    const c = challenge({ pauses: [{ from: at(1, 10), to: at(1, 12) }] });
    const phrases = [{ id: 'a', text: 'One', at: at(1, 11) }, { id: 'b', text: 'Two', at: at(1, 13) }];
    expect(progress(c, { phrases }, at(1, 14)).phrases).toBe(1);
  });
});

describe('cronômetro', () => {
  const media = { title: 'Show', kind: 'series' as const, season: 1, episode: 1 };

  it('conta pelo horário e para na pausa', () => {
    let timer = startTimer(media, 'tv', at(1, 10));
    timer = pauseTimer(timer, at(1, 10, 20));
    expect(elapsedMs(timer, at(1, 15))).toBe(20 * 60_000);
    timer = resumeTimer(timer, at(1, 11));
    expect(elapsedMs(timer, at(1, 11, 10))).toBe(30 * 60_000);
    expect(timerToSession(timer, at(1, 11, 10)).segments).toHaveLength(2);
  });

  it('corrige o tempo sem ficar negativo', () => {
    const timer = adjustTimer(startTimer(media, 'tv', at(1, 10)), -5 * 60_000, at(1, 10, 2));
    expect(elapsedMs(timer, at(1, 10, 2))).toBe(0);
    expect(elapsedMs(timer, at(1, 10, 12))).toBe(10 * 60_000);
  });

  it('tira do fim e acrescenta antes do começo', () => {
    const segments = [{ start: 100, end: 200 }, { start: 300, end: 400 }];
    expect(fitSegments(segments, 150)).toEqual([{ start: 100, end: 200 }, { start: 300, end: 350 }]);
    expect(fitSegments(segments, 230)).toEqual([{ start: 70, end: 200 }, { start: 300, end: 400 }]);
    expect(fitSegments(segments, 0)).toEqual([]);
  });

  it('pergunta quando ficou ligado tempo demais', () => {
    const timer = startTimer(media, 'tv', at(1, 10));
    expect(isForgotten(timer, at(1, 13))).toBe(false);
    expect(isForgotten(timer, at(1, 15))).toBe(true);
    expect(isForgotten(pauseTimer(timer, at(1, 11)), at(1, 23))).toBe(false);
  });
});

it('formata a duração', () => {
  expect([0, 45, 60, 94, 1660].map(formatMinutes)).toEqual(['0 min', '45 min', '1h', '1h34', '27h40']);
});

describe('metas de outras funções', () => {
  // 1º de janeiro de 2026 é uma quinta-feira; a semana seguinte começa no dia 4
  const withGoals = (goals: ChallengeGoal[], over: Partial<Challenge> = {}) =>
    challenge({ rules: [{ from: date(1), minMinutes: 60, minimumDayMinutes: 10, phrasesPerDay: 10, goals }], ...over });
  const did = (kind: GoalKind, day: number, amount: number) => ({ kind, amount, at: at(day) });

  it('conta por dia, por semana e no desafio inteiro', () => {
    const practice = [did('exams', 1, 1), did('trail', 3, 1), did('trail', 4, 1), did('shadowing', 5, 7), did('shadowing', 6, 4)];
    const c = withGoals([
      { kind: 'shadowing', amount: 5, period: 'day' }, { kind: 'trail', amount: 2, period: 'week' }, { kind: 'exams', amount: 1, period: 'total' }
    ]);
    expect(progress(c, { practice }, at(6)).goals.map(g => [g.done, g.met])).toEqual([[4, false], [1, false], [1, true]]);
    expect(progress(c, { practice }, at(5)).goals[0]).toMatchObject({ done: 7, met: true });
  });

  it('não conta o que veio antes do início nem durante a pausa', () => {
    const c = withGoals([{ kind: 'shadowing', amount: 5, period: 'total' }], { startAt: at(1, 13), pauses: [{ from: at(2, 0), to: at(3, 0) }] });
    const p = progress(c, { practice: [did('shadowing', 1, 9), did('shadowing', 2, 9), did('shadowing', 3, 2)] }, at(4));
    expect(p.goals[0].done).toBe(2);
  });

  it('só as metas do desafio inteiro seguram a conclusão, e nenhuma impede o dia', () => {
    const over = { days: 1, totalHours: 1, totalPhrases: 0 };
    const records = { sessions: [manual(1, 60)] };
    const daily = progress(withGoals([{ kind: 'shadowing', amount: 5, period: 'day' }], over), records, at(1));
    expect([daily.watchDays, daily.complete]).toEqual([1, true]);
    const total = withGoals([{ kind: 'exams', amount: 1, period: 'total' }], over);
    expect(progress(total, records, at(1)).complete).toBe(false);
    expect(progress(total, { ...records, practice: [did('exams', 1, 1)] }, at(1)).complete).toBe(true);
  });

  it('mudar uma meta vale da data em diante', () => {
    const c = withGoals([{ kind: 'shadowing', amount: 5, period: 'day' }]);
    const { from: _from, ...rest } = c.rules[0];
    expect(withNewRules(c, rest, date(3), false)).toBe(c.rules);
    const rules = withNewRules(c, { ...rest, goals: [{ kind: 'shadowing', amount: 8, period: 'day' }] }, date(3), true);
    expect(rules.map(r => [r.from, r.goals![0].amount])).toEqual([[date(1), 5], [date(4), 8]]);
  });
});
