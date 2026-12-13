import { useState } from 'react';
import type { Challenge, ChallengeGoal, GoalKind } from '../../types';
import { formatDate, formatMinutes, latestRules, withNewRules, type ChallengeProgress } from '../../utils/challenge';
import { goalInfo, goalText } from '../../utils/challengeGoals';
import { alertsOf } from '../../utils/challengeInsights';
import { toLocalDateStr } from '../../utils/localDate';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { AlertFields } from './AlertFields';
import { ExtraGoals } from './ExtraGoals';
import { BIG, NumberField, ACCENT_BUTTON, Section, ViewHeader } from './parts';

interface EditChallengeProps {
  challenge: Challenge;
  progress: ChallengeProgress;
  onBack: () => void;
  onSave: (changes: Partial<Challenge>) => Promise<void>;
  onTogglePause: () => Promise<void>;
  onEnd: () => Promise<void>;
  onRestart: () => Promise<void>;
}

type Action = 'save' | 'end' | 'restart';

export function EditChallenge({ challenge, progress, onBack, onSave, onTogglePause, onEnd, onRestart }: EditChallengeProps) {
  const latest = latestRules(challenge);
  const [days, setDays] = useState(challenge.days);
  const [hours, setHours] = useState(challenge.totalHours);
  const [minMinutes, setMinMinutes] = useState(latest.minMinutes);
  const [minimumDay, setMinimumDay] = useState(latest.minimumDayMinutes);
  const [perDay, setPerDay] = useState(latest.phrasesPerDay);
  const [phrases, setPhrases] = useState(challenge.totalPhrases);
  const [goals, setGoals] = useState(latest.goals ?? []);
  const [alerts, setAlerts] = useState(alertsOf(challenge));
  const [milestones, setMilestones] = useState(challenge.milestones);
  const [confirming, setConfirming] = useState<Action | null>(null);

  const hasPhrases = challenge.totalPhrases > 0;
  const textOf = (list: ChallengeGoal[], kind: GoalKind) => {
    const goal = list.find(g => g.kind === kind);
    return goal ? goalText(goal) : 'sem meta';
  };
  const orOff = (minutes: number) => minutes > 0 ? formatMinutes(minutes) : 'desligado';
  const rows: [string, string, string][] = [
    ['Quantos dias', `${challenge.days}`, `${days}`],
    ['Total de horas', `${challenge.totalHours}h`, `${hours}h`],
    ['Mínimo por dia', formatMinutes(latest.minMinutes), formatMinutes(minMinutes)],
    ['Dia mínimo', orOff(latest.minimumDayMinutes), orOff(minimumDay)],
    ['Frases por dia', `${latest.phrasesPerDay}`, `${perDay}`],
    ['Total de frases', `${challenge.totalPhrases}`, `${phrases}`],
    ...[...new Set([...(latest.goals ?? []), ...goals].map(g => g.kind))].map((kind): [string, string, string] =>
      [goalInfo(kind).name, textOf(latest.goals ?? [], kind), textOf(goals, kind)])
  ];
  const changes = rows.filter(([, before, after]) => before !== after);
  const problem = days < 1 || minMinutes < 1 || (hasPhrases && (perDay < 1 || phrases < 1)) || goals.some(g => g.amount < 1)
    ? 'Preencha todas as metas com pelo menos 1.'
    : minimumDay >= minMinutes ? 'O dia mínimo precisa ser menor que o mínimo por dia.' : null;

  const done = [
    `${progress.watchDays} ${progress.watchDays === 1 ? 'dia' : 'dias'}`,
    formatMinutes(progress.watchMinutes),
    ...(hasPhrases ? [`${progress.phrases} ${progress.phrases === 1 ? 'frase' : 'frases'}`] : [])
  ].join(', ');

  const save = () => onSave({
    days,
    totalHours: hours,
    totalPhrases: phrases,
    rules: withNewRules(
      challenge,
      { minMinutes, minimumDayMinutes: minimumDay, phrasesPerDay: perDay, goals },
      progress.today.date,
      progress.today.won
    )
  });

  const actions: Record<Action, { title: string; text: string; confirm: string; cancel: string; run: () => Promise<void> }> = {
    save: {
      title: 'Confirmar mudança?',
      text: progress.today.won
        ? 'Hoje já valeu, então as metas novas começam amanhã. Os dias já conquistados não mudam.'
        : 'Vale de hoje em diante. Os dias já conquistados não mudam.',
      confirm: 'Confirmar',
      cancel: 'Cancelar',
      run: save
    },
    end: {
      title: 'Encerrar o desafio?',
      text: `Ele vai para o histórico com o que você fez até aqui: ${done}. Cartões, textos e registros continuam no Memorize.`,
      confirm: 'Sim, encerrar',
      cancel: 'Continuar o desafio',
      run: onEnd
    },
    restart: {
      title: 'Recomeçar do zero?',
      text: `Dias, horas e frases voltam a zero agora. O que você fez até aqui (${done}) fica guardado no histórico.`,
      confirm: 'Sim, recomeçar',
      cancel: 'Cancelar',
      run: onRestart
    }
  };
  const action = confirming && actions[confirming];

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <ViewHeader
        title="Editar desafio"
        subtitle={`O que você já fez continua valendo: ${done}. Só você altera o plano; o app nunca muda nada sozinho.`}
        onBack={onBack}
      />

      <Section title="Metas">
        <div className="flex flex-wrap gap-5">
          <NumberField label="Quantos dias" unit="dias" min={1} max={366} value={days} onChange={setDays} />
          <NumberField label="Total de horas" unit="horas" max={5000} value={hours} onChange={setHours} />
          <NumberField label="Mínimo por dia" unit="min" min={1} max={1440} value={minMinutes} onChange={setMinMinutes} />
          <NumberField label="Dia mínimo (0 desliga)" unit="min" max={1440} value={minimumDay} onChange={setMinimumDay} />
          {hasPhrases && (
            <>
              <NumberField label="Frases por dia" unit="frases" min={1} max={200} value={perDay} onChange={setPerDay} />
              <NumberField label="Total de frases" unit="frases" min={1} max={20000} value={phrases} onChange={setPhrases} />
            </>
          )}
        </div>
      </Section>

      <ExtraGoals goals={goals} onChange={setGoals} />

      {problem && <p role="status" className="text-sm font-semibold text-destructive">{problem}</p>}
      <div className="flex flex-wrap gap-3">
        <Button className={`${BIG} ${ACCENT_BUTTON}`} disabled={changes.length === 0 || !!problem} onClick={() => setConfirming('save')}>Salvar mudanças</Button>
        <Button variant="outline" className={BIG} onClick={onBack}>Cancelar</Button>
      </div>

      <AlertFields
        alerts={alerts}
        onAlerts={setAlerts}
        milestones={milestones}
        onMilestones={setMilestones}
        days={days}
        trackReviews={challenge.trackReviews}
      />
      <Button variant="outline" className={`${BIG} self-start`} onClick={() => void onSave({ alerts, milestones })}>Salvar avisos e marcos</Button>

      <Section title="Vai viajar ou ficou doente?">
        <p className="text-sm text-muted-foreground">
          {progress.paused
            ? `Em pausa desde ${formatDate(toLocalDateStr(challenge.pauses.at(-1)!.from))}. Ao retomar, a data final anda os dias da pausa.`
            : 'Na pausa, nenhum dia é perdido e a data final anda junto.'}
        </p>
        <Button variant="outline" className={`${BIG} self-start`} onClick={() => void onTogglePause()}>
          {progress.paused ? 'Retomar desafio' : 'Pausar desafio'}
        </Button>
      </Section>

      <Section title="Encerrar">
        <p className="text-sm text-muted-foreground">O desafio vai para o histórico. Nada é apagado.</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" className={BIG} onClick={() => setConfirming('restart')}>Recomeçar do zero</Button>
          <Button variant="destructive" className={BIG} onClick={() => setConfirming('end')}>Encerrar desafio</Button>
        </div>
      </Section>

      <Dialog open={!!action} onOpenChange={open => !open && setConfirming(null)}>
        {action && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{action.title}</DialogTitle>
              <DialogDescription>{action.text}</DialogDescription>
            </DialogHeader>
            {confirming === 'save' && (
              <dl className="flex flex-col divide-y divide-border">
                {changes.map(([label, before, after]) => (
                  <div key={label} className="flex justify-between gap-4 py-2">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-semibold">de {before} para {after}</dd>
                  </div>
                ))}
              </dl>
            )}
            <DialogFooter>
              <Button variant="outline" className="h-11 cursor-pointer" onClick={() => setConfirming(null)}>{action.cancel}</Button>
              <Button className={`h-11 cursor-pointer ${ACCENT_BUTTON}`} onClick={() => { setConfirming(null); void action.run(); }}>{action.confirm}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
