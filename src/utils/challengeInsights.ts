import type { Challenge, ChallengeAlerts } from '../types';
import { goalCount, goalInfo } from './challengeGoals';
import { addDays, formatMinutes, weekStart, type ChallengeDay, type ChallengeProgress } from './challenge';

/** Também vale para desafios criados antes de os avisos existirem. */
export const DEFAULT_ALERTS: ChallengeAlerts = { reviewsOver: 60, pace: true, weekly: true };

export const alertsOf = (challenge: Challenge) => challenge.alerts ?? DEFAULT_ALERTS;

/** Aviso de que algo saiu do esperado. As ideias são só texto: o app nunca muda o plano. */
export interface AttentionPoint {
  id: 'reviews' | 'phrases' | 'days' | 'hours';
  /** Frase curta para o aviso da tela principal. */
  short: string;
  title: string;
  why: string;
  ideas: string[];
}

export function attentionPoints(challenge: Challenge, progress: ChallengeProgress, pendingReviews: number): AttentionPoint[] {
  const alerts = alertsOf(challenge);
  if (challenge.status !== 'active' || progress.paused || progress.dayNumber === 0) return [];
  const { rules } = progress.today;
  const points: AttentionPoint[] = [];

  if (challenge.trackReviews && alerts.reviewsOver > 0 && pendingReviews > alerts.reviewsOver) {
    points.push({
      id: 'reviews',
      short: `Há ${pendingReviews} revisões pendentes.`,
      title: 'As revisões estão acumulando',
      why: `Há ${pendingReviews} cartões pendentes, e você pediu para ser avisado acima de ${alerts.reviewsOver}.`,
      ideas: [
        'Divida em blocos de 10 minutos: de manhã, no almoço e à noite.',
        'Faça as revisões antes de assistir, quando a cabeça está mais descansada.',
        'Reescreva ou apague os cartões que você erra sempre. Frase longa demais costuma ser o motivo.',
        'Se continuar subindo, veja o limite de cartões novos nas opções do baralho.'
      ]
    });
  }

  if (!alerts.pace) return points;

  // Menos de um dia de atraso se resolve sozinho e não merece aviso
  if (!progress.phrasesDone && progress.phrasesBehind >= rules.phrasesPerDay) {
    points.push({
      id: 'phrases',
      short: `Faltam ${progress.phrasesBehind} frases para o ritmo.`,
      title: 'As frases estão atrás do ritmo',
      why: `Pelo seu plano, faltam ${progress.phrasesBehind} frases até ontem. A meta continua em ${rules.phrasesPerDay} por dia.`,
      ideas: [
        'Anote a frase na hora em que ouvir, mesmo incompleta, e ajuste depois.',
        'Prefira frases curtas, com uma só novidade.',
        'Reveja uma cena que você já conhece: fica mais fácil pescar frases.',
        'Nos dias com mais tempo, guarde algumas a mais.'
      ]
    });
  }

  const charged = progress.days.filter(d => d.charged);
  const missed = charged.filter(d => d.status !== 'won' && d.date >= addDays(progress.today.date, -7)).length;
  if (progress.watchDays < challenge.days && missed >= 2) {
    points.push({
      id: 'days',
      short: `${missed} dias não contaram na última semana.`,
      title: `${missed} dias não contaram nos últimos 7`,
      why: challenge.consecutive
        ? 'Neste desafio os dias precisam ser seguidos, então cada falha sem o dia mínimo zera a contagem.'
        : 'Nada foi apagado, mas o final andou junto.',
      ideas: [
        `Divida o tempo em dois: ${formatMinutes(Math.ceil(rules.minMinutes / 2))} de cada vez.`,
        'Deixe o próximo episódio escolhido antes da hora de assistir.',
        'Junte com algo que você já faz, como o jantar.',
        ...(rules.minimumDayMinutes > 0 ? [`Em dia ruim, faça pelo menos ${formatMinutes(rules.minimumDayMinutes)} para manter a sequência.`] : [])
      ]
    });
  }

  // Quem já completou os dias vê direto quantas horas faltam
  const daysLeft = challenge.days - progress.watchDays;
  const hoursLeft = challenge.totalHours * 60 - progress.watchMinutes;
  const planned = Math.max(rules.minMinutes, (challenge.totalHours * 60) / challenge.days);
  const needed = daysLeft > 0 ? hoursLeft / daysLeft : 0;
  if (needed > planned * 1.1) {
    points.push({
      id: 'hours',
      short: 'As horas estão abaixo do planejado.',
      title: 'As horas estão abaixo do planejado',
      why: `Para chegar a ${challenge.totalHours}h nos ${daysLeft} dias que faltam, a média precisa ser de ${formatMinutes(Math.ceil(needed))} por dia.`,
      ideas: [
        'Escolha um dia da semana para ver um filme inteiro.',
        'Quando der, veja mais um episódio em vez de parar no mínimo.',
        'Confira se ficou alguma sessão sem registrar.'
      ]
    });
  }
  return points;
}

export interface WeekSummary {
  /** Domingo e sábado da semana. */
  from: string;
  to: string;
  days: ChallengeDay[];
  won: number;
  planned: number;
  minutes: number;
  phrases: number;
  phrasesGoal: number;
  reviewDays: number;
  good: string[];
  attention: string[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Resumo da última semana completa, de domingo a sábado. `null` se o desafio ainda não existia. */
export function lastWeekSummary(challenge: Challenge, progress: ChallengeProgress): WeekSummary | null {
  const { date: today } = progress.today;
  const thisSunday = weekStart(today);
  const from = addDays(thisSunday, -7);
  const to = addDays(thisSunday, -1);
  const days = progress.days.filter(d => d.date >= from && d.date <= to);
  if (days.length === 0) return null;

  const charged = days.filter(d => d.charged);
  const won = days.filter(d => d.status === 'won').length;
  // Um dia a mais, fora do plano, também conta: "6 de 5" não faria sentido
  const planned = days.filter(d => d.charged || d.status === 'won').length;
  const minutes = days.reduce((sum, d) => sum + d.minutes, 0);
  const phrases = days.reduce((sum, d) => sum + d.phrases, 0);
  const phrasesGoal = charged.reduce((sum, d) => sum + d.rules.phrasesPerDay, 0);
  const reviewDays = days.filter(d => d.reviewed).length;
  const minimum = days.filter(d => d.status === 'minimum').length;
  const missed = days.filter(d => d.status === 'missed').length;

  const good: string[] = [];
  const attention: string[] = [];
  if (won > 0 && won === planned) good.push('Todos os dias planejados contaram.');
  if (minimum > 0) good.push(`Em ${plural(minimum, 'dia difícil', 'dias difíceis')} você fez o mínimo e manteve a sequência.`);
  if (missed > 0) attention.push(`${plural(missed, 'dia ficou', 'dias ficaram')} sem o tempo combinado.`);
  if (phrasesGoal > 0) {
    if (phrases >= phrasesGoal) good.push(`Você guardou ${plural(phrases, 'frase', 'frases')} e cumpriu a meta da semana.`);
    else attention.push(`${phrases === 1 ? 'Foi 1 frase' : `Foram ${phrases} frases`} de ${phrasesGoal}.`);
  }
  if (challenge.trackReviews) {
    if (reviewDays === days.length) good.push('As revisões foram zeradas em todos os dias.');
    else attention.push(`As revisões foram zeradas em ${reviewDays} de ${plural(days.length, 'dia', 'dias')}.`);
  }
  for (const { kind, amount, period } of days.at(-1)!.rules.goals ?? []) {
    const { name } = goalInfo(kind);
    if (period === 'day') {
      // A meta pode ter começado ou mudado no meio da semana
      const asked = charged.flatMap(d => {
        const goal = d.rules.goals?.find(g => g.kind === kind && g.period === 'day');
        return goal ? [(d.practice[kind] ?? 0) >= goal.amount] : [];
      });
      if (asked.length === 0) continue;
      const met = asked.filter(Boolean).length;
      if (met === asked.length) good.push(`${name}: meta cumprida em todos os dias planejados.`);
      else attention.push(`${name}: meta cumprida em ${met} de ${plural(asked.length, 'dia', 'dias')}.`);
    } else if (period === 'week') {
      const done = Math.floor(days.reduce((sum, d) => sum + (d.practice[kind] ?? 0), 0));
      if (done >= amount) good.push(`${name}: ${goalCount(kind, done)}, meta da semana cumprida.`);
      // Semana incompleta ou com pausa não teve o tempo combinado
      else if (days.length === 7 && days.every(d => d.status !== 'paused')) {
        attention.push(`${name}: ${done} de ${goalCount(kind, amount)} na semana.`);
      }
    }
  }
  return { from, to, days, won, planned, minutes, phrases, phrasesGoal, reviewDays, good, attention };
}

/** Dias em que cada marco (25%, 50%, 75% e 100%) é alcançado, com a recompensa escolhida. */
export function milestonesOf({ milestones, days }: Challenge): { day: number; reward: string }[] {
  // Em desafios de poucos dias os marcos cairiam no mesmo dia
  if (!milestones || days < 4) return [];
  return milestoneDays(days).map((day, i) => ({ day, reward: (milestones[i] || '').trim() }));
}

export const milestoneDays = (days: number) => [0.25, 0.5, 0.75, 1].map(share => Math.ceil(days * share));

const SEEN_KEY = 'memorize_challenge_seen';

/** O que já foi mostrado neste aparelho: último marco comemorado e última semana resumida. */
export interface ChallengeSeen {
  milestone: number;
  week: string;
}

export function readSeen(challengeId: string): ChallengeSeen {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
    return { milestone: 0, week: '', ...all[challengeId] };
  } catch {
    return { milestone: 0, week: '' };
  }
}

/** Guarda só o desafio atual; os anteriores não mostram mais nada. */
export const writeSeen = (challengeId: string, seen: ChallengeSeen) =>
  localStorage.setItem(SEEN_KEY, JSON.stringify({ [challengeId]: seen }));
