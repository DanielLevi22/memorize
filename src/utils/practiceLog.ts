import { useEffect, useEffectEvent } from 'react';
import { db } from '../db/db';
import type { PracticeKind } from '../types';
import { toLocalDateStr } from './localDate';

/**
 * Atividades próximas viram um registro só, para o banco não crescer a cada frase. O período é curto
 * para o horário continuar valendo nas contas do desafio.
 */
const BURST_MS = 5 * 60_000;
const TICK_MS = 30_000;
/** Aparelho suspenso ou aba congelada: o intervalo até a próxima marcação não foi tempo de prática. */
const MAX_TICK_MS = 2 * TICK_MS;

interface Burst {
  id: string;
  startedAt: number;
  lastItem?: string;
}

// Cada registro pertence a esta aba: dois aparelhos nunca somam no mesmo, e a sincronização só os une
const bursts = new Map<PracticeKind, Burst>();

/**
 * Anota uma prática, para as metas do desafio. `item` identifica a frase ou o cartão: tentar o mesmo
 * de novo, logo em seguida, conta uma vez só.
 */
export async function logPractice(kind: PracticeKind, amount = 1, item?: string): Promise<void> {
  const now = Date.now();
  let burst = bursts.get(kind);
  const sameBurst = burst && now >= burst.startedAt && now - burst.startedAt < BURST_MS
    && toLocalDateStr(now) === toLocalDateStr(burst.startedAt);
  if (item !== undefined && sameBurst && burst!.lastItem === item) return;
  if (!burst || !sameBurst) {
    burst = { id: crypto.randomUUID(), startedAt: now };
    bursts.set(kind, burst);
  }
  burst.lastItem = item;

  const { id, startedAt } = burst;
  try {
    await db.transaction('rw', db.practiceLogs, async () => {
      const saved = await db.practiceLogs.get(id);
      await db.practiceLogs.put({ id, kind, amount: (saved?.amount ?? 0) + amount, timestamp: startedAt, updatedAt: now });
    });
  } catch (err) {
    // Perder uma contagem é melhor que interromper o estudo
    console.error('Erro ao anotar a prática:', err);
  }
}

/** Anota algo que pode ser desfeito, como dominar uma frase. Desmarcar retira da conta. */
export async function setPracticeDone(kind: PracticeKind, item: string, done: boolean): Promise<void> {
  const id = `${kind}:${item}`;
  const now = Date.now();
  try {
    if (done) await db.practiceLogs.put({ id, kind, amount: 1, timestamp: now, updatedAt: now });
    else await db.practiceLogs.delete(id);
  } catch (err) {
    console.error('Erro ao anotar a prática:', err);
  }
}

/**
 * Anota os minutos enquanto `running` for verdadeiro. `isActive` é consultado a cada marcação, para
 * não contar, por exemplo, um texto aberto em uma aba escondida.
 */
export function usePracticeTime(kind: PracticeKind, running: boolean, isActive: () => boolean) {
  const checkActive = useEffectEvent(isActive);

  useEffect(() => {
    if (!running) return;
    let since = Date.now();
    let wasActive = checkActive();
    const mark = () => {
      const now = Date.now();
      const elapsed = Math.min(MAX_TICK_MS, now - since);
      if (wasActive && elapsed >= 1000) void logPractice(kind, elapsed / 60_000);
      since = now;
      wasActive = checkActive();
    };
    const interval = setInterval(mark, TICK_MS);
    document.addEventListener('visibilitychange', mark);
    // Fechar a aba não desmonta a tela
    window.addEventListener('pagehide', mark);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', mark);
      window.removeEventListener('pagehide', mark);
      mark();
    };
  }, [kind, running]);
}
