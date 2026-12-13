import { useState, type ReactNode } from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import type { AppTab, Challenge, WatchSession } from '../../types';
import { formatDate, formatMinutes, mediaLabel, sessionDate, sessionMinutes, type ChallengeProgress } from '../../utils/challenge';
import { goalCount, goalDeadline, goalInfo } from '../../utils/challengeGoals';
import { milestonesOf, type AttentionPoint } from '../../utils/challengeInsights';
import { toLocalDateStr } from '../../utils/localDate';
import { PLACE_TEXT } from '../../utils/watchTimer';
import { Button } from '../ui/button';
import { BIG, Meter, ACCENT, ACCENT_BUTTON } from './parts';

const ACTION = 'h-11 rounded-xl px-4 cursor-pointer';

/** Total de dias, horas e o quadro com os dias conquistados. */
export function WatchPanel({ challenge, progress }: { challenge: Challenge; progress: ChallengeProgress }) {
  const { watchDays, watchMinutes, today } = progress;
  const partial = today.won || challenge.status !== 'active' ? 0 : Math.min(1, today.minutes / today.rules.minMinutes) * 100;
  return (
    <section className={`rounded-2xl p-6 grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] ${ACCENT}`}>
      <div>
        <h2 className="font-semibold">Filmes e séries</h2>
        <p className="text-7xl font-extrabold tabular-nums leading-none my-2">{watchDays}</p>
        <p className="font-semibold">de {challenge.days} dias com {formatMinutes(today.rules.minMinutes)} ou mais</p>
        <p className="mt-2 text-sm text-[#e0f1fb]">{formatMinutes(watchMinutes)} de {challenge.totalHours}h assistidas</p>
      </div>
      <div>
        <div aria-hidden="true" className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1">
          {Array.from({ length: challenge.days }, (_, i) => (
            <span
              key={i}
              className={`aspect-square rounded-[4px] ${i < watchDays ? 'bg-white' : 'bg-white/20'}`}
              style={i === watchDays && partial > 0
                ? { background: `linear-gradient(to top, #8fd0f5 ${partial}%, rgb(255 255 255 / .2) ${partial}%)` }
                : undefined}
            />
          ))}
        </div>
        <p className="mt-3 text-sm text-[#e0f1fb]">
          {challenge.consecutive
            ? 'Cada quadrado é um dia conquistado. Neste desafio os dias precisam ser seguidos.'
            : 'Cada quadrado é um dia conquistado. Dia perdido não apaga nada, só adia o final.'}
        </p>
      </div>
    </section>
  );
}

function SessionList({ sessions, onDelete }: { sessions: WatchSession[]; onDelete: (id: string) => Promise<void> }) {
  const [all, setAll] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  if (sessions.length === 0) return null;
  const sorted = [...sessions].sort((a, b) => sessionDate(b).localeCompare(sessionDate(a)) || b.createdAt - a.createdAt);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">O que você assistiu</h2>
      <ul className="rounded-2xl border border-border divide-y divide-border">
        {sorted.slice(0, all ? undefined : 5).map(s => (
          <li key={s.id} className="flex items-center gap-3 px-5 py-3">
            <div className="flex-1 min-w-0">
              <p className="font-semibold truncate">{mediaLabel(s)}</p>
              <p className="text-sm text-muted-foreground">
                {formatDate(sessionDate(s))}, {PLACE_TEXT[s.place]}{s.source === 'manual' && ', registrado à mão'}
              </p>
            </div>
            <span className="font-semibold tabular-nums whitespace-nowrap">{formatMinutes(sessionMinutes(s))}</span>
            {confirming === s.id ? (
              <Button variant="destructive" className={ACTION} onClick={() => void onDelete(s.id)}>Apagar</Button>
            ) : (
              <Button variant="ghost" className="size-11 cursor-pointer" aria-label={`Apagar registro: ${mediaLabel(s)}`} onClick={() => setConfirming(s.id)}>
                <Trash2 />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {sorted.length > 5 && !all && (
        <Button variant="outline" className={`${ACTION} self-start`} onClick={() => setAll(true)}>Ver todos os {sorted.length} registros</Button>
      )}
    </section>
  );
}

interface GoalRowProps {
  title: string;
  amount: string;
  meter: ReactNode;
  note?: string;
  children: ReactNode;
}

function GoalRow({ title, amount, meter, note, children }: GoalRowProps) {
  return (
    <div className="p-5 flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="flex justify-between gap-3">
          <h3 className="font-semibold">{title}</h3>
          <span className="text-muted-foreground tabular-nums whitespace-nowrap">{amount}</span>
        </div>
        {meter}
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

interface ChallengeOverviewProps {
  challenge: Challenge;
  progress: ChallengeProgress;
  /** Só as sessões que contam neste desafio. */
  sessions: WatchSession[];
  timerOpen: boolean;
  attention: AttentionPoint[];
  /** Há uma semana fechada para resumir, e se ela já foi vista. */
  week: { seen: boolean } | null;
  /** Frases com série definida que ainda esperam tradução. */
  waitingPhrases: number;
  reviews: { pending: number; doneToday: number };
  onEdit: () => void;
  onHistory: () => void;
  onResume: () => Promise<void>;
  onWatch: () => void;
  onManual: () => void;
  onYesterday: () => void;
  onAttention: () => void;
  onWeek: () => void;
  onMine: () => void;
  onReview: () => void;
  onOpenTab: (tab: AppTab) => void;
  onDeleteSession: (id: string) => Promise<void>;
}

export function ChallengeOverview({
  challenge, progress, sessions, timerOpen, attention, week, waitingPhrases, reviews, onEdit, onHistory, onResume, onWatch, onManual,
  onYesterday, onAttention, onWeek, onMine, onReview, onOpenTab, onDeleteSession
}: ChallengeOverviewProps) {
  const { today, dayNumber, paused, streak } = progress;
  const { rules } = today;
  const hasPhrases = challenge.totalPhrases > 0;
  const phrasesLeft = Math.max(0, rules.phrasesPerDay - today.phrases);

  const milestones = milestonesOf(challenge);
  const nextMilestone = milestones.find(m => m.day > progress.watchDays);
  const toMilestone = nextMilestone ? nextMilestone.day - progress.watchDays : 0;
  // Só depois de um dia que contou: quem está parado há semanas não precisa do aviso todo dia
  const yesterdayMissed = !paused && today.minutes === 0
    && progress.days.at(-2)?.status === 'missed' && ['won', 'minimum'].includes(progress.days.at(-3)?.status ?? '');

  let subtitle = 'Os dias estão completos. Faltam as horas.';
  if (paused) subtitle = `Pausado desde ${formatDate(toLocalDateStr(challenge.pauses.at(-1)!.from))}. Nenhum dia é perdido.`;
  else if (dayNumber === 0) subtitle = `Começa em ${formatDate(challenge.startDate)}.`;
  else if (progress.expectedEnd) subtitle = `Dia ${dayNumber}. Sem falhar mais nenhum dia, você termina em ${formatDate(progress.expectedEnd)}.`;
  else if (progress.watchDone) {
    const missing = [!progress.phrasesDone && 'as frases', !progress.goalsDone && 'as outras metas'].filter(Boolean).join(' e ');
    subtitle = `Dias e horas concluídos. O desafio continua aberto até você terminar ${missing}, ou até decidir encerrar.`;
  }

  const status: string[] = [];
  if (streak > 0) status.push(`${streak} ${streak === 1 ? 'dia seguido' : 'dias seguidos'}.`);
  if (rules.minimumDayMinutes > 0 && !today.won) {
    const minimum = formatMinutes(rules.minimumDayMinutes);
    status.push(today.minutes >= rules.minimumDayMinutes ? `O mínimo de hoje, ${minimum}, já foi feito.` : `Com ${minimum} hoje você mantém a sequência.`);
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{challenge.name}</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">{subtitle}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className={ACTION} onClick={onHistory}>Histórico</Button>
          <Button variant="outline" className={ACTION} onClick={onEdit}>Editar desafio</Button>
        </div>
      </header>

      {timerOpen && (
        <button type="button" onClick={onWatch} className="rounded-2xl bg-[#07141d] text-white px-5 py-4 flex justify-between gap-4 text-left cursor-pointer">
          <span className="font-semibold">Seu cronômetro está aberto</span>
          <span className="font-semibold text-[#62bdf0]">Voltar a ele</span>
        </button>
      )}

      {attention.length > 0 && (
        <button type="button" onClick={onAttention} className="rounded-2xl bg-[#ffe9a8] text-[#3d2c00] px-5 py-4 flex flex-wrap justify-between gap-x-4 gap-y-2 text-left cursor-pointer">
          <span>
            <strong>{attention.length === 1 ? '1 ponto pede sua atenção.' : `${attention.length} pontos pedem sua atenção.`}</strong>{' '}
            {attention.map(p => p.short).join(' ')}
          </span>
          <span className="font-bold">Ver estratégias</span>
        </button>
      )}

      {week && !week.seen && (
        <button type="button" onClick={onWeek} className="rounded-2xl bg-muted px-5 py-4 flex justify-between gap-4 text-left cursor-pointer">
          <span className="font-semibold">O resumo da sua semana está pronto</span>
          <span className="font-semibold text-[#0a5c8f] dark:text-[#62bdf0]">Ver</span>
        </button>
      )}

      {yesterdayMissed && (
        <section className="rounded-2xl border border-border px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Ontem ficou em branco</h2>
            <p className="text-sm text-muted-foreground">
              {challenge.consecutive
                ? 'Neste desafio os dias precisam ser seguidos, então a contagem recomeçou. Suas horas e frases continuam.'
                : 'Nada do que você já fez foi apagado. O final só andou um dia.'}
            </p>
          </div>
          <Button variant="outline" className={ACTION} onClick={onYesterday}>Assisti, mas não registrei</Button>
        </section>
      )}

      <WatchPanel challenge={challenge} progress={progress} />

      {paused && (
        <section className="flex flex-col gap-3">
          <Button className={`${BIG} ${ACCENT_BUTTON} self-start`} onClick={() => void onResume()}>Retomar desafio</Button>
          <p className="text-sm text-muted-foreground">Quando você retomar, a data final anda os dias da pausa.</p>
        </section>
      )}

      {!paused && dayNumber > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold">Hoje</h2>
            <p className="text-sm text-muted-foreground">{status.join(' ')}</p>
          </div>
          <div className="rounded-2xl border border-border divide-y divide-border">
            <GoalRow
              title={today.won ? 'O dia já vale' : `Assistir mais ${formatMinutes(Math.ceil(rules.minMinutes - today.minutes))}`}
              amount={today.won ? formatMinutes(today.minutes) : `${Math.floor(today.minutes)} de ${rules.minMinutes} min`}
              meter={<Meter accent label="Tempo assistido hoje" value={today.minutes} max={rules.minMinutes} />}
            >
              <Button className={`${ACTION} ${ACCENT_BUTTON}`} onClick={onWatch}>Assistir na TV</Button>
              <Button variant="outline" className={ACTION} onClick={onManual}>Registrar tempo</Button>
            </GoalRow>

            {hasPhrases && (
              <GoalRow
                title={phrasesLeft === 0 ? 'Frases do dia feitas' : `Minerar mais ${phrasesLeft} ${phrasesLeft === 1 ? 'frase' : 'frases'}`}
                amount={`${today.phrases} de ${rules.phrasesPerDay}`}
                meter={<Meter label="Frases de hoje" value={today.phrases} max={rules.phrasesPerDay} />}
                note={waitingPhrases > 0
                  ? `${waitingPhrases === 1 ? '1 frase espera tradução' : `${waitingPhrases} frases esperam tradução`} na Mineração. O app tenta de novo quando você abrir esta tela com internet.`
                  : undefined}
              >
                <Button variant="outline" className={ACTION} onClick={onMine}>Abrir Mineração</Button>
              </GoalRow>
            )}

            {challenge.trackReviews && (reviews.pending > 0 ? (
              <GoalRow
                title="Zerar as revisões"
                amount={`${reviews.doneToday} de ${reviews.doneToday + reviews.pending}`}
                meter={<Meter label="Revisões de hoje" value={reviews.doneToday} max={reviews.doneToday + reviews.pending} />}
              >
                <Button variant="outline" className={ACTION} onClick={onReview}>Ir para os baralhos</Button>
              </GoalRow>
            ) : (
              <p className="p-5 flex flex-wrap items-center gap-2">
                <CheckCircle2 className="text-[#0a5c8f] dark:text-[#62bdf0]" size={22} aria-hidden="true" />
                <span className="font-semibold">Revisões em dia</span>
                {reviews.doneToday > 0 && (
                  <span className="text-sm text-muted-foreground">{reviews.doneToday} {reviews.doneToday === 1 ? 'cartão revisado' : 'cartões revisados'} hoje</span>
                )}
              </p>
            ))}

            {progress.goals.map(goal => {
              const { name, todo, tab, action } = goalInfo(goal.kind);
              return (
                <GoalRow
                  key={goal.kind}
                  title={goal.met ? `${name}: meta cumprida` : todo(goalCount(goal.kind, Math.ceil(goal.amount - goal.done)))}
                  amount={`${Math.floor(goal.done)} de ${goalCount(goal.kind, goal.amount)}`}
                  meter={<Meter label={name} value={goal.done} max={goal.amount} />}
                  note={goalDeadline(goal, today.date)}
                >
                  <Button variant="outline" className={ACTION} onClick={() => onOpenTab(tab)}>{action}</Button>
                </GoalRow>
              );
            })}
          </div>
        </section>
      )}

      {(hasPhrases || challenge.trackReviews || nextMilestone) && (
        <section aria-label="Totais" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 border-t border-border pt-6">
          {hasPhrases && (
            <div>
              <p><strong className="text-4xl font-extrabold tabular-nums">{progress.phrases}</strong> <span className="font-semibold">de {challenge.totalPhrases} frases</span></p>
              <p className="text-sm text-muted-foreground mt-1">
                {progress.phrasesDone
                  ? 'Meta de frases concluída.'
                  : `Sua meta segue em ${rules.phrasesPerDay} por dia.${progress.phrasesBehind > 0 ? ` Você está ${progress.phrasesBehind} atrás do ritmo.` : ''}`}
              </p>
            </div>
          )}
          {challenge.trackReviews && (
            <div>
              <p>
                <strong className="text-4xl font-extrabold tabular-nums">{progress.reviewDays}</strong>{' '}
                <span className="font-semibold">{progress.reviewDays === 1 ? 'dia com revisões zeradas' : 'dias com revisões zeradas'}</span>
              </p>
              <p className="text-sm text-muted-foreground mt-1">Conta os dias em que você abriu o app e não deixou nada pendente.</p>
            </div>
          )}
          {nextMilestone && (
            <div>
              <p><strong className="text-4xl font-extrabold tabular-nums">{nextMilestone.day}</strong> <span className="font-semibold">é o próximo marco</span></p>
              <p className="text-sm text-muted-foreground mt-1">
                {toMilestone === 1 ? 'Falta 1 dia' : `Faltam ${toMilestone} dias`}{nextMilestone.reward && `. Recompensa: ${nextMilestone.reward}`}.
              </p>
            </div>
          )}
        </section>
      )}

      {week && <Button variant="outline" className={`${ACTION} self-start`} onClick={onWeek}>Resumo da semana</Button>}

      <SessionList sessions={sessions} onDelete={onDeleteSession} />
    </div>
  );
}
