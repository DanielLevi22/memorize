import type { TextResource } from '../types';
import { CEFR_LEVELS, isTextStudied, type CefrLevel } from './cefrLevelContent';
import { todayLocalStr } from './localDate';

type PlanText = Pick<TextResource, 'id' | 'title' | 'cefrLevel' | 'lines'>;

/**
 * Escolhe a leitura do dia: primeiro o que já foi começado no nível do aluno, depois um texto
 * novo do nível. Esgotado o nível, procura no seguinte mais próximo e, por fim, nos anteriores.
 */
export function pickDailyReading<T extends PlanText>(texts: T[], level: CefrLevel): T | undefined {
  const start = Math.max(0, CEFR_LEVELS.indexOf(level));
  const order = [...CEFR_LEVELS.slice(start), ...CEFR_LEVELS.slice(0, start).reverse()];

  for (const candidate of order) {
    const open = texts.filter(t => t.cefrLevel === candidate && t.lines?.length && !isTextStudied(t));
    if (open.length > 0) return open.find(t => t.lines.some(l => l.mastered)) ?? open[0];
  }
  return undefined;
}

/** Revisões concluídas quando a meta foi batida ou não sobrou card para hoje. */
export function isReviewDone(studiedToday: number, dailyGoal: number, remaining: number): boolean {
  return remaining === 0 || studiedToday >= dailyGoal;
}

const SPEAKING_KEY = 'memorize_last_speaking_date';

/** Registra que o aluno falou hoje (estudo por voz, karaokê ou conversação). */
export function markSpeakingPractice(): void {
  localStorage.setItem(SPEAKING_KEY, todayLocalStr());
}

export function hasSpokenToday(): boolean {
  return localStorage.getItem(SPEAKING_KEY) === todayLocalStr();
}
