import type { Revision } from '../types';
import { FSRS_DEFAULT_WEIGHTS, fsrsNextState, type FsrsState } from './srs';
import { toLocalDateStr } from './localDate';

/**
 * Calibração dos pesos do FSRS com o histórico do próprio usuário, no navegador.
 *
 * Procura os pesos que melhor preveem quais cards foram lembrados (log loss) e só os aceita se
 * também preverem melhor em cards que ficaram FORA do ajuste. Sem essa checagem, um histórico
 * curto produziria pesos que decoram o passado e pioram o agendamento.
 */

/** Mínimo de revisões com previsão a conferir. Abaixo disso o ajuste é só ruído. */
export const MIN_REVIEWS_TO_OPTIMIZE = 300;

interface Step { grade: number; elapsedDays: number; }
type CardHistory = Step[];

export type OptimizeResult =
  | { status: 'insufficient'; reviews: number }
  | { status: 'no-improvement'; reviews: number }
  | { status: 'optimized'; reviews: number; weights: number[]; improvement: number };

/** Limites de cada peso, para o ajuste não sair de valores com sentido. */
const BOUNDS: [number, number][] = [
  [0.1, 100], [0.1, 100], [0.1, 100], [0.1, 100],
  [1, 10], [0.1, 5], [0.1, 5], [0, 0.5],
  [0, 3], [0.1, 0.8], [0.01, 2.5],
  [0.5, 5], [0.01, 0.2], [0.01, 0.9], [0.01, 2],
  [0.01, 1], [1, 4]
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Uma sequência por card, com a primeira resposta de cada dia (as repetições no mesmo dia não medem memória). */
export function buildHistories(revisions: Revision[]): CardHistory[] {
  const byCard = new Map<string, Revision[]>();
  for (const revision of revisions) {
    const list = byCard.get(revision.cardId);
    if (list) list.push(revision);
    else byCard.set(revision.cardId, [revision]);
  }

  const histories: CardHistory[] = [];
  // Ordem estável: a separação entre ajuste e conferência não pode depender da ordem do banco
  for (const cardId of [...byCard.keys()].sort()) {
    const sorted = byCard.get(cardId)!.sort((a, b) => a.timestamp - b.timestamp);
    if (sorted[0].wasNew === false) continue; // Começo desconhecido (ex.: importado do Anki)

    const steps: CardHistory = [];
    let lastDay = '';
    let lastTime = 0;
    for (const revision of sorted) {
      const day = toLocalDateStr(revision.timestamp);
      if (day === lastDay) continue;
      steps.push({
        grade: Math.max(1, Math.min(4, Math.round(revision.rating))),
        elapsedDays: lastDay ? (revision.timestamp - lastTime) / DAY_MS : 0
      });
      lastDay = day;
      lastTime = revision.timestamp;
    }
    if (steps.length > 1) histories.push(steps);
  }
  return histories;
}

/** Erro médio das previsões de lembrança (log loss). Menor é melhor. */
export function averageLoss(histories: CardHistory[], weights: readonly number[]): number {
  let total = 0;
  let count = 0;
  for (const steps of histories) {
    let state: FsrsState | null = null;
    for (const { grade, elapsedDays } of steps) {
      if (state) {
        const recall = Math.max(0.001, Math.min(0.999, Math.pow(0.9, elapsedDays / state.stability)));
        total -= Math.log(grade > 1 ? recall : 1 - recall);
        count++;
      }
      state = fsrsNextState(state, grade, elapsedDays, weights);
    }
  }
  return count ? total / count : Infinity;
}

const countPredictions = (histories: CardHistory[]) =>
  histories.reduce((sum, steps) => sum + steps.length - 1, 0);

/** Uma nota melhor no primeiro contato nunca deve render estabilidade menor. */
const hasOrderedInitialStability = (w: readonly number[]) => w[0] <= w[1] && w[1] <= w[2] && w[2] <= w[3];

export async function optimizeFsrsWeights(revisions: Revision[]): Promise<OptimizeResult> {
  const histories = buildHistories(revisions);
  const reviews = countPredictions(histories);
  if (reviews < MIN_REVIEWS_TO_OPTIMIZE) return { status: 'insufficient', reviews };

  const training = histories.filter((_, i) => i % 5 !== 0);
  const holdout = histories.filter((_, i) => i % 5 === 0);
  const trainingCount = countPredictions(training);

  // Com pouco dado, afastar-se dos pesos padrão precisa compensar mais
  const objective = (w: readonly number[]) => {
    const distance = w.reduce((sum, value, i) => {
      const range = BOUNDS[i][1] - BOUNDS[i][0];
      return sum + ((value - FSRS_DEFAULT_WEIGHTS[i]) / range) ** 2;
    }, 0);
    return averageLoss(training, w) + distance / trainingCount;
  };

  let best = [...FSRS_DEFAULT_WEIGHTS];
  let bestScore = objective(best);

  // Busca por coordenadas: varia um peso por vez e refina o passo quando ninguém mais melhora
  for (let step = 0.4; step > 0.02; step /= 2) {
    for (let round = 0; round < 4; round++) {
      let improved = false;
      for (let i = 0; i < best.length; i++) {
        for (const direction of [1, -1]) {
          const [min, max] = BOUNDS[i];
          const candidate = [...best];
          const delta = Math.max(Math.abs(best[i]), 0.05) * step * direction;
          candidate[i] = Math.max(min, Math.min(max, best[i] + delta));
          if (candidate[i] === best[i] || !hasOrderedInitialStability(candidate)) continue;
          const score = objective(candidate);
          if (score < bestScore) {
            best = candidate;
            bestScore = score;
            improved = true;
            break;
          }
        }
      }
      await new Promise(resolve => setTimeout(resolve, 0)); // Não congela a tela
      if (!improved) break;
    }
  }

  const before = averageLoss(holdout, FSRS_DEFAULT_WEIGHTS);
  const after = averageLoss(holdout, best);
  const improvement = (before - after) / before;
  if (!(improvement > 0.005)) return { status: 'no-improvement', reviews };

  return { status: 'optimized', reviews, improvement, weights: best.map(w => Number(w.toFixed(4))) };
}
