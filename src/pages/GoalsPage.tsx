import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toast } from 'sonner';
import { ChallengeForm, ChallengeModels } from '../components/goals/ChallengeForm';
import { ChallengeOverview, WatchPanel } from '../components/goals/ChallengeOverview';
import { EditChallenge } from '../components/goals/EditChallenge';
import { AttentionView, MilestoneView, WeekView } from '../components/goals/Insights';
import { ManualEntry } from '../components/goals/ManualEntry';
import { BIG, ACCENT_BUTTON, useNow, ViewHeader } from '../components/goals/parts';
import { WatchFlow } from '../components/goals/WatchFlow';
import { Button } from '../components/ui/button';
import { db, DEFAULT_PRESET_ID, miningDb } from '../db/db';
import type { AppTab, Challenge, Deck, WatchSession } from '../types';
import {
  collectPhrases, computeProgress, countsFrom, formatDate, formatMinutes, latestRules, mediaLabel, rulesOn
} from '../utils/challenge';
import { draftToChallenge, type ChallengeDraft } from '../utils/challengeDraft';
import { loadPractice } from '../utils/challengeGoals';
import { alertsOf, attentionPoints, lastWeekSummary, milestonesOf, readSeen, writeSeen, type ChallengeSeen } from '../utils/challengeInsights';
import { completeEpisodeTexts, filePendingPhrases, savePhrase } from '../utils/challengePhrases';
import { toLocalDateStr } from '../utils/localDate';
import { readTimer, writeTimer, type TimerNote, type WatchTimer } from '../utils/watchTimer';

interface GoalsPageProps {
  decks: Deck[];
  reviews: { pending: number; doneToday: number };
  onOpenMining: () => void;
  onOpenDecks: () => void;
  onOpenTab: (tab: AppTab) => void;
}

type View = 'overview' | 'watch' | 'manual' | 'yesterday' | 'edit' | 'history' | 'attention' | 'week';

const PAGE = 'w-full max-w-5xl mx-auto py-2 flex flex-col gap-6';

const updateChallenge = (id: string, changes: Partial<Challenge>) =>
  db.challenges.update(id, { ...changes, updatedAt: Date.now() });

/** Leva as frases para a Leitura e o baralho. Sem internet elas esperam na fila, e a tela avisa. */
async function organizePhrases() {
  try {
    await completeEpisodeTexts();
    await filePendingPhrases();
  } catch (err) {
    console.warn('Frases ficaram na fila de Mineração:', err);
  }
}

/** Aba Objetivos: o desafio com metas, calculado a partir do que o usuário fez. */
export function GoalsPage({ decks, reviews, onOpenMining, onOpenDecks, onOpenTab }: GoalsPageProps) {
  const challenges = useLiveQuery(() => db.challenges.orderBy('createdAt').reverse().toArray());
  const sessions = useLiveQuery(() => db.watchSessions.toArray());
  const reviewDays = useLiveQuery(() => db.reviewDays.toArray());
  const mined = useLiveQuery(() => db.minedSentences.toArray());
  const pendingItems = useLiveQuery(() => miningDb.miningItems.where('status').equals('pending').toArray());

  // Só o desafio ativo mostra as outras metas
  const practice = useLiveQuery(async () => {
    const current = await db.challenges.where('status').equals('active').first();
    return current ? loadPractice(current.startAt) : [];
  });

  const now = useNow(30_000);
  const [timer, setTimerState] = useState<WatchTimer | null>(readTimer);
  const [view, setView] = useState<View>(() => readTimer() ? 'watch' : 'overview');
  const [draft, setDraft] = useState<ChallengeDraft | null>(null);

  // Só para redesenhar depois de marcar algo como visto
  const [, setSeenAt] = useState(0);

  const setTimer = (next: WatchTimer | null) => {
    writeTimer(next);
    setTimerState(next);
  };

  useEffect(() => { void organizePhrases(); }, []);

  // Cada troca de tela começa do topo
  const creating = !!draft;
  useEffect(() => { document.querySelector('main')?.scrollTo(0, 0); }, [view, creating]);

  const records = useMemo(() => sessions && reviewDays && mined && pendingItems && practice
    ? { sessions, reviewDays, practice, phrases: collectPhrases(pendingItems, mined) }
    : null, [sessions, reviewDays, mined, pendingItems, practice]);

  const active = challenges?.find(c => c.status === 'active');
  // Os registros mudam entre um tique e outro; a hora usada nunca pode ser anterior a eles
  const progress = useMemo(
    () => active && records ? computeProgress(active, records, Math.max(now, Date.now())) : null,
    [active, records, now]
  );

  // A conclusão é gravada para o desafio ir ao histórico com a data em que terminou
  const activeId = active?.id;
  const complete = !!progress?.complete;
  useEffect(() => {
    if (activeId && complete) void updateChallenge(activeId, { status: 'completed', endedAt: Date.now() });
  }, [activeId, complete]);

  if (!challenges || !records) return null;

  const start = async () => {
    if (!draft) return;
    const deckId = draft.deckId || crypto.randomUUID();
    const at = Date.now();
    await db.transaction('rw', db.decks, db.challenges, async () => {
      if (draft.minePhrases && !draft.deckId) {
        await db.decks.add({
          id: deckId, name: draft.name.trim(), description: 'Frases mineradas no desafio.', presetId: DEFAULT_PRESET_ID, createdAt: at, updatedAt: at
        });
      }
      await db.challenges.add(draftToChallenge(draft, deckId, at));
    });
    setDraft(null);
    setView('overview');
  };

  if (draft) {
    return (
      <div className={PAGE}>
        <ChallengeForm draft={draft} decks={decks} onChange={setDraft} onBack={() => setDraft(null)} onStart={start} />
      </div>
    );
  }

  const past = challenges.filter(c => c !== active);

  if (view === 'history') {
    return (
      <div className={PAGE}>
        <ViewHeader title="Histórico" subtitle="Seus desafios terminados." onBack={() => setView('overview')} />
        {past.length === 0 ? <p className="text-muted-foreground">Nenhum desafio terminado ainda.</p> : (
          <ul className="rounded-2xl border border-border divide-y divide-border">
            {past.map(c => {
              const p = computeProgress(c, records, now);
              return (
                <li key={c.id} className="p-5">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {p.watchDays} de {c.days} dias, {formatMinutes(p.watchMinutes)}{c.totalPhrases > 0 && `, ${p.phrases} frases`}.{' '}
                    {c.status === 'completed' ? 'Concluído' : 'Encerrado'}{c.endedAt && ` em ${formatDate(toLocalDateStr(c.endedAt))}`}.
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        {active
          ? <p className="text-sm text-muted-foreground">Só dá para ter um desafio por vez. Para começar outro, conclua ou encerre o atual.</p>
          : <Button className={`${BIG} ${ACCENT_BUTTON} self-start`} onClick={() => setView('overview')}>Criar desafio</Button>}
      </div>
    );
  }

  if (!active || !progress) {
    // Recém-concluído: fica na tela até o usuário criar outro
    const finished = challenges[0]?.status === 'completed' ? challenges[0] : undefined;
    const summary = finished && computeProgress(finished, records, now);
    const extras = finished && summary && [
      finished.totalPhrases > 0 && `${summary.phrases} frases mineradas`,
      finished.trackReviews && `${summary.reviewDays} ${summary.reviewDays === 1 ? 'dia' : 'dias'} com revisões zeradas`
    ].filter(Boolean).join(' e ');
    return (
      <div className={PAGE}>
        {finished && summary ? (
          <>
            <ViewHeader title={`Você concluiu: ${finished.name}`} subtitle={finished.endedAt ? `Em ${formatDate(toLocalDateStr(finished.endedAt))}.` : undefined} />
            <WatchPanel challenge={finished} progress={summary} />
            {milestonesOf(finished).at(-1)?.reward && (
              <p>Sua recompensa: <strong>{milestonesOf(finished).at(-1)!.reward}</strong></p>
            )}
            {extras && <p className="font-semibold">{extras}.</p>}
            <h2 className="text-xl font-bold">Criar um novo desafio</h2>
          </>
        ) : (
          <ViewHeader
            title={past.length > 0 ? 'Crie um novo desafio' : 'Crie seu primeiro desafio'}
            subtitle="Escolha quantos dias, quanto fazer em cada um e o que conta. Comece por um modelo e ajuste depois."
          />
        )}
        <ChallengeModels onPick={setDraft} />
        {past.length > 0 && <Button variant="outline" className={`${BIG} self-start`} onClick={() => setView('history')}>Ver histórico</Button>}
      </div>
    );
  }

  const saveWatch = async (session: WatchSession | null, notes: TimerNote[]) => {
    if (session) await db.watchSessions.put(session);
    for (const note of notes) await savePhrase(note.id, note.text, timer!.media, note.at);
    setTimer(null);
    setView('overview');
    toast.success(notes.length > 0 ? 'Tudo salvo. As frases vão para a Leitura e viram cartões.' : 'Tempo salvo no desafio.');
    void organizePhrases();
  };

  const saveManual = async (session: WatchSession) => {
    const date = session.date!;
    const before = progress.minutesByDay.get(date) || 0;
    const total = before + session.minutes!;
    const { minMinutes } = rulesOn(active, date);
    await db.watchSessions.put(session);
    setView('overview');
    toast.success(`${mediaLabel(session)}: ${formatMinutes(session.minutes!)} salvos.`, {
      description: before < minMinutes && total >= minMinutes
        ? `O dia ${formatDate(date)} passou a contar, com ${formatMinutes(total)}.`
        : `O dia ${formatDate(date)} soma ${formatMinutes(total)}.`
    });
  };

  /** Com o cronômetro aberto, pausar ou encerrar deixaria o tempo dele sem desafio. */
  const withoutTimer = (action: () => Promise<void>) => async () => {
    if (!timer) return action();
    toast.warning('Termine ou descarte o cronômetro antes.');
    setView('watch');
  };

  const togglePause = withoutTimer(async () => {
    const at = Date.now();
    await updateChallenge(active.id, {
      pauses: progress.paused
        ? active.pauses.map(p => p.to === undefined ? { ...p, to: at } : p)
        : [...active.pauses, { from: at }]
    });
    setView('overview');
  });

  const end = withoutTimer(async () => {
    await updateChallenge(active.id, { status: 'ended', endedAt: Date.now() });
    setView('history');
  });

  const restart = withoutTimer(async () => {
    const at = Date.now();
    const today = toLocalDateStr(at);
    await db.transaction('rw', db.challenges, async () => {
      await updateChallenge(active.id, { status: 'ended', endedAt: at });
      await db.challenges.add({
        ...active, id: crypto.randomUUID(), startDate: today, startAt: at, rules: [{ ...latestRules(active), from: today }],
        initial: undefined, pauses: [], createdAt: at, updatedAt: at
      });
    });
    setView('overview');
  });

  const seen = readSeen(active.id);
  const markSeen = (changes: Partial<ChallengeSeen>) => {
    writeSeen(active.id, { ...seen, ...changes });
    setSeenAt(Date.now());
  };
  const milestones = milestonesOf(active);
  const reached = milestones.filter(m => m.day <= progress.watchDays).length - 1;
  const attention = attentionPoints(active, progress, reviews.pending);
  const week = alertsOf(active).weekly ? lastWeekSummary(active, progress) : null;
  const openWeek = () => {
    if (week) markSeen({ week: week.from });
    setView('week');
  };

  const canWatch = !progress.paused && progress.dayNumber > 0;

  if (view === 'watch' && (timer || canWatch)) {
    return (
      <div className={PAGE}>
        <WatchFlow
          timer={timer}
          setTimer={setTimer}
          sessions={records.sessions}
          progressWith={(session, at) =>
            computeProgress(active, session ? { ...records, sessions: [...records.sessions, session] } : records, at)}
          collectsPhrases={active.totalPhrases > 0}
          onBack={() => setView('overview')}
          onManual={() => setView('manual')}
          onSave={saveWatch}
        />
        {timer && <Button variant="ghost" className="h-11 self-start cursor-pointer" onClick={() => setView('overview')}>Ver o desafio</Button>}
      </div>
    );
  }

  if (view === 'attention') {
    return (
      <div className={PAGE}>
        <AttentionView points={attention} onBack={() => setView('overview')} onEdit={() => setView('edit')} />
      </div>
    );
  }

  if (view === 'week' && week) {
    return (
      <div className={PAGE}>
        <WeekView week={week} hasAttention={attention.length > 0} onAttention={() => setView('attention')} onBack={() => setView('overview')} />
      </div>
    );
  }

  if (view === 'manual' || view === 'yesterday') {
    return (
      <div className={PAGE}>
        <ManualEntry
          sessions={records.sessions}
          startDate={active.startDate}
          today={progress.today.date}
          forYesterday={view === 'yesterday'}
          onBack={() => setView('overview')}
          onSave={saveManual}
        />
      </div>
    );
  }

  if (view === 'edit') {
    return (
      <div className={PAGE}>
        <EditChallenge
          challenge={active}
          progress={progress}
          onBack={() => setView('overview')}
          onSave={async changes => {
            await updateChallenge(active.id, changes);
            setView('overview');
            toast.success('Desafio atualizado.');
          }}
          onTogglePause={togglePause}
          onEnd={end}
          onRestart={restart}
        />
      </div>
    );
  }

  if (reached >= 0 && milestones[reached].day > seen.milestone) {
    return (
      <div className={PAGE}>
        <MilestoneView milestones={milestones} index={reached} onContinue={() => markSeen({ milestone: milestones[reached].day })} />
      </div>
    );
  }

  return (
    <div className={PAGE}>
      <ChallengeOverview
        challenge={active}
        progress={progress}
        sessions={records.sessions.filter(s => countsFrom(s, active))}
        timerOpen={!!timer}
        attention={attention}
        week={week && { seen: seen.week >= week.from }}
        waitingPhrases={(pendingItems || []).filter(i => i.media).length}
        reviews={reviews}
        onEdit={() => setView('edit')}
        onHistory={() => setView('history')}
        onResume={togglePause}
        onWatch={() => setView('watch')}
        onManual={() => setView('manual')}
        onYesterday={() => setView('yesterday')}
        onAttention={() => setView('attention')}
        onWeek={openWeek}
        onMine={onOpenMining}
        onReview={onOpenDecks}
        onOpenTab={onOpenTab}
        onDeleteSession={id => db.watchSessions.delete(id)}
      />
    </div>
  );
}
