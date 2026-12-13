import { db } from '../db/db';
import type { AppTab, ChallengeGoal, GoalKind, Revision } from '../types';
import { addDays, formatDate, weekStart, type PracticeEntry } from './challenge';

interface GoalInfo {
  kind: GoalKind;
  name: string;
  /** Como a função é contada. */
  hint: string;
  unit: [one: string, many: string];
  /** "Ouvir mais 10 min na Playlist". */
  todo: (left: string) => string;
  /** Sugestão inicial, que o usuário ajusta. */
  start: Pick<ChallengeGoal, 'amount' | 'period'>;
  tab: AppTab;
  action: string;
}

/** Só entram aqui as funções que o app consegue contar sozinho. */
export const GOAL_GROUPS: { title: string; goals: GoalInfo[] }[] = [
  {
    title: 'Ouvir',
    goals: [
      {
        kind: 'playlist', name: 'Playlist', hint: 'Conta o tempo com o áudio tocando na Playlist.', unit: ['min', 'min'],
        todo: left => `Ouvir mais ${left} na Playlist`, start: { amount: 20, period: 'day' }, tab: 'playlist', action: 'Abrir Playlist'
      },
      {
        kind: 'karaoke', name: 'Karaokê', hint: 'Conta quando a música chega ao fim.', unit: ['música', 'músicas'],
        todo: left => `Cantar mais ${left} no Karaokê`, start: { amount: 3, period: 'week' }, tab: 'karaoke', action: 'Abrir Karaokê'
      }
    ]
  },
  {
    title: 'Ler',
    goals: [
      {
        kind: 'reading', name: 'Leitura', hint: 'Conta o tempo com um texto aberto na tela.', unit: ['min', 'min'],
        todo: left => `Ler por mais ${left}`, start: { amount: 15, period: 'day' }, tab: 'reading', action: 'Abrir Leitura'
      },
      {
        kind: 'trail', name: 'Textos da Trilha', hint: 'Conta quando você domina todas as frases de um texto da Trilha.', unit: ['texto', 'textos'],
        todo: left => `Terminar mais ${left} da Trilha`, start: { amount: 2, period: 'week' }, tab: 'library', action: 'Abrir Trilha'
      },
      {
        kind: 'mastered', name: 'Frases dominadas', hint: 'Conta quando você marca a frase como dominada na Leitura.', unit: ['frase', 'frases'],
        todo: left => `Dominar mais ${left} na Leitura`, start: { amount: 10, period: 'day' }, tab: 'reading', action: 'Abrir Leitura'
      }
    ]
  },
  {
    title: 'Falar',
    goals: [
      {
        kind: 'shadowing', name: 'Shadowing', hint: 'Conta cada frase repetida em voz alta, na Leitura ou no Karaokê.', unit: ['frase', 'frases'],
        todo: left => `Fazer shadowing de mais ${left}`, start: { amount: 10, period: 'day' }, tab: 'reading', action: 'Abrir Leitura'
      },
      {
        kind: 'pronunciation', name: 'Desafio de pronúncia', hint: 'Conta cada frase falada no desafio de pronúncia da Leitura.', unit: ['frase', 'frases'],
        todo: left => `Pronunciar mais ${left} na Leitura`, start: { amount: 10, period: 'day' }, tab: 'reading', action: 'Abrir Leitura'
      },
      {
        kind: 'conversation', name: 'Conversação com a IA', hint: 'Conta cada mensagem que você envia.', unit: ['mensagem', 'mensagens'],
        todo: left => `Enviar mais ${left} na Conversação`, start: { amount: 10, period: 'day' }, tab: 'conversation', action: 'Abrir Conversação'
      },
      {
        kind: 'spokenCards', name: 'Cartões em voz alta', hint: 'Conta cada cartão respondido no estudo por voz.', unit: ['cartão', 'cartões'],
        todo: left => `Responder mais ${left} em voz alta`, start: { amount: 10, period: 'day' }, tab: 'cefr', action: 'Ir para os baralhos'
      }
    ]
  },
  {
    title: 'Escrever',
    goals: [
      {
        kind: 'writing', name: 'Escrita na Leitura', hint: 'Conta cada frase conferida no modo escrita da Leitura.', unit: ['frase', 'frases'],
        todo: left => `Escrever mais ${left} na Leitura`, start: { amount: 5, period: 'day' }, tab: 'reading', action: 'Abrir Leitura'
      },
      {
        kind: 'writtenCards', name: 'Cartões por escrito', hint: 'Conta cada cartão respondido no estudo por escrita.', unit: ['cartão', 'cartões'],
        todo: left => `Responder mais ${left} por escrito`, start: { amount: 10, period: 'day' }, tab: 'cefr', action: 'Ir para os baralhos'
      }
    ]
  },
  {
    title: 'Vocabulário',
    goals: [
      {
        kind: 'newCards', name: 'Cartões novos', hint: 'Conta cada cartão estudado pela primeira vez. O limite diário do baralho continua valendo.', unit: ['cartão', 'cartões'],
        todo: left => `Estudar mais ${left} pela primeira vez`, start: { amount: 10, period: 'day' }, tab: 'cefr', action: 'Ir para os baralhos'
      }
    ]
  },
  {
    title: 'Avaliar',
    goals: [
      {
        kind: 'exams', name: 'Exame de nível', hint: 'Conta cada exame entregue, com qualquer nota.', unit: ['exame', 'exames'],
        todo: left => `Fazer mais ${left} de nível`, start: { amount: 1, period: 'total' }, tab: 'exams', action: 'Abrir exames'
      }
    ]
  }
];

const BY_KIND = new Map(GOAL_GROUPS.flatMap(g => g.goals).map(info => [info.kind, info]));

export const goalInfo = (kind: GoalKind) => BY_KIND.get(kind)!;

export const PERIODS: [ChallengeGoal['period'], string][] = [['day', 'Por dia'], ['week', 'Por semana'], ['total', 'No desafio']];

/** "10 frases", "1 exame". */
export const goalCount = (kind: GoalKind, amount: number) => `${amount} ${goalInfo(kind).unit[amount === 1 ? 0 : 1]}`;

/** "10 frases por dia". */
export const goalText = ({ kind, amount, period }: ChallengeGoal) =>
  `${goalCount(kind, amount)} ${PERIODS.find(([key]) => key === period)![1].toLowerCase()}`;

/** Até quando a meta vai. Vazio para as diárias, que ficam sob o título "Hoje". */
export function goalDeadline({ period }: ChallengeGoal, today: string): string | undefined {
  if (period === 'week') return `Meta da semana, até sábado, ${formatDate(addDays(weekStart(today), 6))}.`;
  return period === 'total' ? 'Meta para o desafio inteiro.' : undefined;
}

/** Tudo o que conta para as metas extras desde um momento. */
export async function loadPractice(since: number): Promise<PracticeEntry[]> {
  const [logs, asNew, attempts] = await Promise.all([
    db.practiceLogs.where('timestamp').aboveOrEqual(since).toArray(),
    db.revisions.where('timestamp').aboveOrEqual(since).filter(r => !!r.wasNew).toArray(),
    db.cefrExamAttempts.filter(a => a.timestamp >= since).toArray()
  ]);
  // Um cartão errado pode voltar marcado como novo, até meses depois; só a primeira revisão dele conta
  const firsts = new Map<string, Revision>();
  for (const r of await db.revisions.where('cardId').anyOf([...new Set(asNew.map(r => r.cardId))]).toArray()) {
    const first = firsts.get(r.cardId);
    if (!first || r.timestamp < first.timestamp) firsts.set(r.cardId, r);
  }
  return [
    ...logs.map(({ kind, amount, timestamp }) => ({ kind, amount, at: timestamp })),
    ...[...firsts.values()].filter(r => r.wasNew && r.timestamp >= since)
      .map((r): PracticeEntry => ({ kind: 'newCards', amount: 1, at: r.timestamp })),
    ...attempts.map((a): PracticeEntry => ({ kind: 'exams', amount: 1, at: a.timestamp }))
  ];
}
