import type { Challenge, ChallengeGoal, ChallengeRules, GoalKind, MediaRef, MinedSentence, MiningItem, ReviewDay, WatchSession } from '../types';
import { toLocalDateStr } from './localDate';

const MINUTE = 60_000;

type Segment = { start: number; end: number };

/** Frase guardada, venha ela da fila de Mineração ou do histórico. */
export interface CapturedPhrase {
  id: string;
  text: string;
  at: number;
}

/** Algo feito em outra função do app. */
export interface PracticeEntry {
  kind: GoalKind;
  amount: number;
  at: number;
}

export interface GoalProgress extends ChallengeGoal {
  /** Feito no dia, na semana ou no desafio, conforme o período. */
  done: number;
  met: boolean;
}

export interface ChallengeRecords {
  sessions: WatchSession[];
  phrases: CapturedPhrase[];
  reviewDays: ReviewDay[];
  practice: PracticeEntry[];
}

export interface ChallengeDay {
  date: string;
  minutes: number;
  phrases: number;
  /** As revisões foram zeradas neste dia. */
  reviewed: boolean;
  practice: Partial<Record<GoalKind, number>>;
  rules: ChallengeRules;
  status: 'won' | 'minimum' | 'missed' | 'off' | 'paused' | 'open';
  /** O plano pedia algo neste dia, que já terminou. */
  charged: boolean;
}

export interface ChallengeProgress {
  /** Dia do desafio, sem contar os que passaram inteiros em pausa. 0 = ainda não começou. */
  dayNumber: number;
  watchDays: number;
  watchMinutes: number;
  /** Dias seguidos com pelo menos o dia mínimo. */
  streak: number;
  phrases: number;
  /** Frases que faltam para o ritmo planejado até ontem. */
  phrasesBehind: number;
  reviewDays: number;
  today: { date: string; minutes: number; phrases: number; rules: ChallengeRules; won: boolean };
  minutesByDay: Map<string, number>;
  /** Cada dia desde o início, até hoje. */
  days: ChallengeDay[];
  /** Data em que termina sem falhar mais nenhum dia. `undefined` quando já concluiu os dias ou está em pausa. */
  expectedEnd?: string;
  paused: boolean;
  watchDone: boolean;
  phrasesDone: boolean;
  /** Metas de outras funções em vigor hoje. */
  goals: GoalProgress[];
  /** As metas para o desafio inteiro foram cumpridas. As diárias e semanais não seguram a conclusão. */
  goalsDone: boolean;
  complete: boolean;
}

/** Meia-noite local de uma data "YYYY-MM-DD". */
export function dateStart(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).getTime();
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return toLocalDateStr(new Date(year, month - 1, day + days));
}

/** Domingo da semana de uma data. */
export const weekStart = (date: string) => addDays(date, -weekdayOf(date));

const weekdayOf = (date: string) => new Date(dateStart(date)).getDay();

/** Compara frases sem diferenciar maiúsculas, pontuação e espaços. */
export const phraseKey = (text: string) =>
  text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ').trim();

/** Une períodos que se sobrepõem, para o mesmo tempo não contar duas vezes. */
export function mergeSegments(segments: Segment[]): Segment[] {
  const merged: Segment[] = [];
  for (const { start, end } of segments.filter(s => s.end > s.start).sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1];
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else merged.push({ start, end });
  }
  return merged;
}

/** Minutos assistidos em cada dia local. Uma sessão que passa da meia-noite é dividida entre os dois dias. */
export function watchMinutesByDay(sessions: WatchSession[], from: number, until: number): Map<string, number> {
  const byDay = new Map<string, number>();
  const add = (date: string, minutes: number) =>
    byDay.set(date, Math.min(24 * 60, (byDay.get(date) || 0) + minutes));

  const segments = sessions.flatMap(s => s.segments || [])
    .map(s => ({ start: Math.max(s.start, from), end: Math.min(s.end, until) }));
  for (const { start, end } of mergeSegments(segments)) {
    for (let at = start; at < end;) {
      const date = toLocalDateStr(at);
      const stop = Math.min(end, dateStart(addDays(date, 1)));
      add(date, (stop - at) / MINUTE);
      at = stop;
    }
  }

  const firstDate = toLocalDateStr(from);
  const lastDate = toLocalDateStr(until);
  for (const { segments: timed, date, minutes, createdAt } of sessions) {
    // `createdAt` só importa quando o desafio recomeçou no meio do dia
    if (timed || !date || !minutes || date < firstDate || date > lastDate || createdAt < from) continue;
    add(date, minutes);
  }
  return byDay;
}

/** Junta a fila e o histórico. O mesmo id pode estar nos dois enquanto os aparelhos não sincronizam. */
export function collectPhrases(pending: MiningItem[], mined: MinedSentence[]): CapturedPhrase[] {
  const byId = new Map<string, CapturedPhrase>();
  for (const item of pending) {
    if (item.status === 'pending') byId.set(item.id, { id: item.id, text: item.originalText || '', at: item.createdAt });
  }
  for (const s of mined) byId.set(s.id, { id: s.id, text: s.originalText || '', at: s.capturedAt ?? s.timestamp });
  return [...byId.values()];
}

/** Regra em vigor em um dia. */
export function rulesOn(challenge: Challenge, date: string): ChallengeRules {
  const sorted = [...challenge.rules].sort((a, b) => a.from.localeCompare(b.from));
  return sorted.filter(r => r.from <= date).pop() ?? sorted[0];
}

/** Últimas metas diárias definidas pelo usuário, mesmo que só comecem amanhã. */
export const latestRules = (challenge: Challenge) =>
  challenge.rules.reduce((latest, r) => r.from > latest.from ? r : latest);

/** Dia em que a sessão aparece na lista. */
export const sessionDate = (s: WatchSession) => s.date ?? toLocalDateStr(s.segments?.[0]?.start ?? s.createdAt);

export const sessionMinutes = (s: WatchSession) =>
  s.minutes ?? (s.segments || []).reduce((sum, { start, end }) => sum + (end - start) / MINUTE, 0);

/** A sessão conta, mesmo que só em parte, neste desafio. */
export const countsFrom = (s: WatchSession, { startAt, startDate }: Challenge) =>
  s.segments ? s.segments.some(({ end }) => end > startAt) : s.createdAt >= startAt && s.date! >= startDate;

const isPaused = (challenge: Challenge) => challenge.pauses.some(p => p.to === undefined);

/** Calcula todo o progresso a partir dos registros. */
export function computeProgress(challenge: Challenge, records: ChallengeRecords, currentTime: number): ChallengeProgress {
  const now = challenge.endedAt ?? currentTime;
  const today = toLocalDateStr(now);
  const { startDate, startAt, initial } = challenge;
  const started = startDate <= today;
  const pausedAt = (time: number) => challenge.pauses.some(p => time >= p.from && time < (p.to ?? Infinity));
  // Um dia tocado pela pausa não é cobrado, mas o que foi feito nele continua valendo
  const pausedOn = (date: string) => challenge.pauses.some(p =>
    p.from < dateStart(addDays(date, 1)) && (p.to ?? Infinity) > dateStart(date));
  const pausedAllDay = (date: string) => challenge.pauses.some(p =>
    p.from <= dateStart(date) && (p.to ?? Infinity) >= dateStart(addDays(date, 1)));
  const planned = (date: string) => challenge.weekdays.includes(weekdayOf(date));

  const minutesByDay = watchMinutesByDay(records.sessions, startAt, now);

  const seen = new Set<string>();
  const phrasesByDay = new Map<string, number>();
  for (const { id, text, at } of [...records.phrases].sort((a, b) => a.at - b.at)) {
    if (at < startAt || at > now || pausedAt(at)) continue;
    // Foto e áudio ainda sem texto contam pelo próprio registro
    const key = phraseKey(text) || id;
    if (seen.has(key)) continue;
    seen.add(key);
    const date = toLocalDateStr(at);
    phrasesByDay.set(date, (phrasesByDay.get(date) || 0) + 1);
  }

  const practiceByDay = new Map<string, Partial<Record<GoalKind, number>>>();
  for (const { kind, amount, at } of records.practice) {
    if (at < startAt || at > now || pausedAt(at)) continue;
    const date = toLocalDateStr(at);
    const day = practiceByDay.get(date) ?? {};
    day[kind] = (day[kind] ?? 0) + amount;
    practiceByDay.set(date, day);
  }

  let watchDays = initial?.days ?? 0;
  let streak = 0;
  let dayNumber = 0;
  let phrasesExpected = initial?.phrases ?? 0;
  const reviewed = new Set(records.reviewDays.map(d => d.id));
  const days: ChallengeDay[] = [];
  for (let date = startDate; date <= today; date = addDays(date, 1)) {
    const rules = rulesOn(challenge, date);
    const minutes = minutesByDay.get(date) || 0;
    const won = minutes >= rules.minMinutes;
    const kept = won || (rules.minimumDayMinutes > 0 && minutes >= rules.minimumDayMinutes);
    const paused = pausedOn(date);
    if (!pausedAllDay(date)) dayNumber++;
    const charged = date < today && planned(date) && !paused;
    if (won) watchDays++;
    if (kept) streak++;
    else if (charged) {
      streak = 0;
      // Quem já completou os dias não os perde enquanto termina as horas ou as frases
      if (challenge.consecutive && watchDays < challenge.days) watchDays = 0;
    }
    if (charged) phrasesExpected += rules.phrasesPerDay;
    days.push({
      date, minutes, rules, charged, phrases: phrasesByDay.get(date) || 0, reviewed: reviewed.has(date),
      practice: practiceByDay.get(date) ?? {},
      status: won ? 'won' : kept ? 'minimum' : paused ? 'paused' : !planned(date) ? 'off' : charged ? 'missed' : 'open'
    });
  }

  const phrases = seen.size + (initial?.phrases ?? 0);
  const watchMinutes = [...minutesByDay.values()].reduce((sum, m) => sum + m, 0) + (initial?.hours ?? 0) * 60;
  const todayRules = rulesOn(challenge, today);
  const todayMinutes = minutesByDay.get(today) || 0;
  const todayWon = started && todayMinutes >= todayRules.minMinutes;
  const paused = isPaused(challenge);
  const daysLeft = challenge.days - watchDays;

  let expectedEnd: string | undefined;
  if (daysLeft > 0 && !paused && challenge.weekdays.length > 0) {
    let date = !started ? startDate : todayWon ? addDays(today, 1) : today;
    for (let left = daysLeft; ; date = addDays(date, 1)) {
      if (planned(date) && --left === 0) break;
    }
    expectedEnd = date;
  }

  const watchDone = daysLeft <= 0 && watchMinutes >= challenge.totalHours * 60;
  const phrasesDone = phrases >= challenge.totalPhrases;
  const goals = (todayRules.goals ?? []).map((goal): GoalProgress => {
    const from = { day: today, week: weekStart(today), total: startDate }[goal.period];
    const done = days.reduce((sum, d) => d.date >= from ? sum + (d.practice[goal.kind] ?? 0) : sum, 0);
    return { ...goal, done, met: done >= goal.amount };
  });
  const goalsDone = goals.every(g => g.period !== 'total' || g.met);
  return {
    dayNumber,
    watchDays,
    watchMinutes,
    streak,
    phrases,
    phrasesBehind: Math.max(0, Math.min(phrasesExpected, challenge.totalPhrases) - phrases),
    reviewDays: records.reviewDays.filter(d => d.id >= startDate && d.id <= today).length,
    today: { date: today, minutes: todayMinutes, phrases: phrasesByDay.get(today) || 0, rules: todayRules, won: todayWon },
    minutesByDay,
    days,
    expectedEnd,
    paused,
    watchDone,
    phrasesDone,
    goals,
    goalsDone,
    complete: watchDone && phrasesDone && goalsDone
  };
}

/**
 * Aplica novas metas diárias sem mexer nos dias já conquistados. Se hoje já valeu, a mudança começa
 * amanhã: subir o mínimo não pode tirar o dia que o usuário acabou de ganhar.
 */
export function withNewRules(
  challenge: Challenge,
  changes: Omit<ChallengeRules, 'from'>,
  today: string,
  todayWon: boolean
): ChallengeRules[] {
  const from = challenge.startDate > today ? challenge.startDate : todayWon ? addDays(today, 1) : today;
  const current = rulesOn(challenge, from);
  const same = current.minMinutes === changes.minMinutes
    && current.minimumDayMinutes === changes.minimumDayMinutes
    && current.phrasesPerDay === changes.phrasesPerDay
    && JSON.stringify(current.goals ?? []) === JSON.stringify(changes.goals ?? []);
  if (same) return challenge.rules;
  return [...challenge.rules.filter(r => r.from < from), { from, ...changes }];
}

/** "45 min", "1h", "27h40". */
export function formatMinutes(minutes: number): string {
  const total = Math.floor(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, '0')}`;
}

/** "22 de março", com o ano quando não for o atual. */
export function formatDate(date: string): string {
  const value = new Date(dateStart(date));
  const sameYear = value.getFullYear() === new Date().getFullYear();
  return value.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** "T1 E4"; vazio para filmes. */
export const episodeLabel = ({ kind, season, episode }: MediaRef) =>
  kind === 'series' ? `T${season ?? 1} E${episode ?? 1}` : '';

/** "The Blacklist, T1 E4". */
export const mediaLabel = (media: MediaRef) => [media.title, episodeLabel(media)].filter(Boolean).join(', ');
