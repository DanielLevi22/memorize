import { toLocalDateStr } from './localDate';
import type { Streak } from '../types';

const STREAK_KEY = 'memorize_streak_data';

function getLocalDateString(date: Date = new Date()): string {
  return toLocalDateStr(date);
}

/** Conta os dias consecutivos que terminam na última data do histórico. */
function countTrailingDays(history: string[]): number {
  const days = new Set(history);
  const last = [...days].sort().pop();
  if (!last) return 0;
  const cursor = new Date(`${last}T12:00:00`);
  let count = 0;
  while (days.has(toLocalDateStr(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

/** Une a sequência de dois aparelhos: todo dia estudado em qualquer um deles conta. */
export function mergeStreaks(a: Streak, b: Streak): Streak {
  const history = [...new Set([...(a.history || []), ...(b.history || [])])].sort();
  const latest = (a.lastStudyDate || '') >= (b.lastStudyDate || '') ? a : b;
  return {
    history,
    lastStudyDate: latest.lastStudyDate || '',
    currentStreak: Math.max(latest.currentStreak || 0, countTrailingDays(history))
  };
}

export function saveStreak(streak: Streak): void {
  localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
}

function getYesterdayDateString(): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return getLocalDateString(yesterday);
}

/**
 * Carrega os dados de streak do localStorage ou inicializa um novo
 */
export function getStreak(): Streak {
  const data = localStorage.getItem(STREAK_KEY);
  if (!data) {
    return {
      currentStreak: 0,
      lastStudyDate: '',
      history: []
    };
  }

  try {
    const streak: Streak = JSON.parse(data);
    
    // Validar se o streak expirou (se o último estudo foi antes de ontem, o streak quebrou)
    const yesterdayStr = getYesterdayDateString();
    
    if (
      // Comparação por ordem, não por igualdade: datas gravadas em UTC por versões antigas
      // podem estar um dia à frente e não devem zerar a sequência.
      streak.lastStudyDate &&
      streak.lastStudyDate < yesterdayStr
    ) {
      // Streak quebrado, zera o contador atual mas mantém o histórico
      streak.currentStreak = 0;
      localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
    }
    
    return streak;
  } catch (e) {
    return {
      currentStreak: 0,
      lastStudyDate: '',
      history: []
    };
  }
}

/**
 * Registra um estudo para o dia atual e atualiza o streak
 */
export function recordStudy(): Streak {
  const streak = getStreak();
  const todayStr = getLocalDateString();
  const yesterdayStr = getYesterdayDateString();

  // Se já estudou hoje, nada muda
  if (streak.lastStudyDate >= todayStr) {
    return streak;
  }

  if (streak.lastStudyDate === yesterdayStr) {
    // Estudou ontem e está estudando hoje: incrementa o streak
    streak.currentStreak += 1;
  } else {
    // Primeiro estudo de todos ou quebrou o streak: inicia em 1
    streak.currentStreak = 1;
  }

  streak.lastStudyDate = todayStr;
  
  if (!streak.history.includes(todayStr)) {
    streak.history.push(todayStr);
  }

  localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
  return streak;
}
