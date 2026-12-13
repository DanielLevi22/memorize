import type { Challenge, ChallengeAlerts, ChallengeGoal } from '../types';
import { dateStart } from './challenge';
import { DEFAULT_ALERTS } from './challengeInsights';
import { todayLocalStr } from './localDate';

/** O que o usuário preenche ao criar um desafio. */
export interface ChallengeDraft {
  name: string;
  startDate: string;
  days: number;
  minMinutes: number;
  totalHours: number;
  weekdays: number[];
  consecutive: boolean;
  minePhrases: boolean;
  totalPhrases: number;
  phrasesPerDay: number;
  /** Vazio cria um baralho com o nome do desafio. */
  deckId: string;
  trackReviews: boolean;
  goals: ChallengeGoal[];
  minimumDayMinutes: number;
  alerts: ChallengeAlerts;
  milestones?: string[];
  startedBefore: boolean;
  initial: { days: number; hours: number; phrases: number };
}

/** Na ordem de `Date.getDay()`. */
export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const draft = (over: Partial<ChallengeDraft>): ChallengeDraft => ({
  name: 'Desafio dos 100 dias', startDate: todayLocalStr(), days: 100, minMinutes: 60, totalHours: 100,
  weekdays: [0, 1, 2, 3, 4, 5, 6], consecutive: false, minePhrases: true, totalPhrases: 1000, phrasesPerDay: 10,
  deckId: '', trackReviews: true, goals: [], minimumDayMinutes: 10, alerts: DEFAULT_ALERTS, milestones: ['', '', '', ''], startedBefore: false, initial: { days: 0, hours: 0, phrases: 0 }, ...over
});

export const CHALLENGE_MODELS: { title: string; text: string; action: string; make: () => ChallengeDraft }[] = [
  {
    title: 'Desafio dos 100 dias',
    text: '100 dias, 1 hora por dia de filme ou série, 1000 frases e revisões em dia.',
    action: 'Usar este modelo',
    make: () => draft({})
  },
  {
    title: 'Um mês para começar',
    text: '30 dias, 30 minutos por dia e 150 frases. Bom para criar o hábito.',
    action: 'Usar este modelo',
    make: () => draft({
      name: 'Um mês para começar', days: 30, minMinutes: 30, totalHours: 15, totalPhrases: 150, phrasesPerDay: 5, minimumDayMinutes: 5
    })
  },
  {
    title: 'Do zero',
    text: 'Você escolhe as metas, o tempo e as regras.',
    action: 'Criar do zero',
    make: () => draft({ name: '', minePhrases: false, trackReviews: false, minimumDayMinutes: 0, milestones: undefined })
  }
];

/** O que falta para o desafio poder começar. */
export function findDraftProblem(d: ChallengeDraft): string | null {
  if (!d.name.trim()) return 'Dê um nome ao desafio.';
  if (!d.startDate) return 'Escolha a data de início.';
  if (d.days < 1) return 'O desafio precisa de pelo menos 1 dia.';
  if (d.minMinutes < 1) return 'Diga quantos minutos fazem o dia valer.';
  if (d.weekdays.length === 0) return 'Escolha pelo menos um dia da semana.';
  if (d.minimumDayMinutes >= d.minMinutes) return 'O dia mínimo precisa ser menor que o tempo que faz o dia valer.';
  if (d.minePhrases && (d.totalPhrases < 1 || d.phrasesPerDay < 1)) return 'Diga quantas frases quer minerar por dia e no total.';
  if (d.goals.some(g => g.amount < 1)) return 'Diga quanto quer fazer em cada meta extra.';
  if (d.startedBefore && d.initial.days >= d.days) return 'Os dias já feitos precisam ser menos que o total do desafio.';
  return null;
}

/** Transforma o formulário no desafio que será gravado. */
export function draftToChallenge(d: ChallengeDraft, deckId: string | undefined, now: number): Challenge {
  return {
    id: crypto.randomUUID(),
    name: d.name.trim(),
    status: 'active',
    startDate: d.startDate,
    startAt: dateStart(d.startDate),
    days: d.days,
    totalHours: d.totalHours,
    totalPhrases: d.minePhrases ? d.totalPhrases : 0,
    rules: [{
      from: d.startDate,
      minMinutes: d.minMinutes,
      minimumDayMinutes: d.minimumDayMinutes,
      phrasesPerDay: d.minePhrases ? d.phrasesPerDay : 0,
      goals: d.goals
    }],
    weekdays: d.weekdays,
    consecutive: d.consecutive,
    trackReviews: d.trackReviews,
    deckId: d.minePhrases ? deckId : undefined,
    initial: d.startedBefore ? { ...d.initial, phrases: d.minePhrases ? d.initial.phrases : 0 } : undefined,
    pauses: [],
    alerts: d.alerts,
    milestones: d.milestones,
    createdAt: now,
    updatedAt: now
  };
}
