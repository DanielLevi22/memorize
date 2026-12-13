import type { ReactNode } from 'react';
import { Check, Minus, Pause, X } from 'lucide-react';
import { dateStart, formatDate, formatMinutes, type ChallengeDay } from '../../utils/challenge';
import { WEEKDAYS } from '../../utils/challengeDraft';
import type { AttentionPoint, WeekSummary } from '../../utils/challengeInsights';
import { Button } from '../ui/button';
import { BIG, ACCENT, ACCENT_BUTTON, ViewHeader } from './parts';

interface AttentionViewProps {
  points: AttentionPoint[];
  onBack: () => void;
  onEdit: () => void;
}

/** O que saiu do esperado e ideias para melhorar. Nenhum botão daqui muda o plano. */
export function AttentionView({ points, onBack, onEdit }: AttentionViewProps) {
  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <ViewHeader
        title="Pontos de atenção"
        subtitle="Seu plano continua igual. Aqui estão só avisos e ideias: quem decide mudar alguma coisa é você."
        onBack={onBack}
      />
      {points.length === 0 && <p>Tudo dentro do esperado agora.</p>}
      {points.map(({ id, title, why, ideas }) => (
        <section key={id} className="rounded-2xl border border-border p-5 flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p>{why}</p>
          <h3 className="text-sm font-semibold mt-1">O que você pode tentar</h3>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 marker:text-muted-foreground">
            {ideas.map(idea => <li key={idea}>{idea}</li>)}
          </ul>
        </section>
      ))}
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">Se quiser mesmo mudar uma meta, você faz isso em Editar desafio. O app não altera nada sozinho.</p>
        <Button variant="outline" className={`${BIG} self-start`} onClick={onEdit}>Editar desafio</Button>
      </div>
    </div>
  );
}

const STATUS: Record<ChallengeDay['status'], { label: string; icon: ReactNode; className: string }> = {
  won: { label: 'contou', icon: <Check size={18} />, className: ACCENT },
  minimum: { label: 'dia mínimo', icon: <Check size={18} />, className: 'bg-[#cfe6f4] text-[#073f63]' },
  missed: { label: 'não contou', icon: <X size={18} />, className: 'bg-muted text-muted-foreground' },
  off: { label: 'fora do plano', icon: <Minus size={18} />, className: 'bg-muted text-muted-foreground' },
  paused: { label: 'em pausa', icon: <Pause size={18} />, className: 'bg-muted text-muted-foreground' },
  open: { label: 'em andamento', icon: <Minus size={18} />, className: 'bg-muted text-muted-foreground' }
};

interface WeekViewProps {
  week: WeekSummary;
  hasAttention: boolean;
  onAttention: () => void;
  onBack: () => void;
}

export function WeekView({ week, hasAttention, onAttention, onBack }: WeekViewProps) {
  const { won, planned, days, good, attention } = week;
  const result = planned === 0 ? 'Semana de descanso' : `${won} de ${planned} ${planned === 1 ? 'dia contou' : 'dias contaram'}`;
  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <ViewHeader
        title={planned > 0 && won / planned >= 0.7 ? `Semana boa: ${result}` : result}
        subtitle={`${formatDate(week.from)} a ${formatDate(week.to)}`}
        onBack={onBack}
      />
      <section className="flex flex-col gap-4">
        <p><strong className="text-4xl font-extrabold tabular-nums">{formatMinutes(week.minutes)}</strong> <span className="font-semibold">assistidas na semana</span></p>
        <ul className="grid grid-cols-7 gap-1.5">
          {days.map(day => {
            const { label, icon, className } = STATUS[day.status];
            return (
              <li key={day.date} className="flex flex-col items-center gap-1 text-center text-xs sm:text-sm">
                <span className="font-semibold">{WEEKDAYS[new Date(dateStart(day.date)).getDay()]}</span>
                <span role="img" aria-label={label} title={label} className={`size-9 sm:size-11 rounded-xl flex items-center justify-center ${className}`}>{icon}</span>
                <span className="tabular-nums text-muted-foreground">{formatMinutes(day.minutes)}</span>
              </li>
            );
          })}
        </ul>
      </section>
      {good.length > 0 && <Notes title="O que foi bem" notes={good} />}
      {attention.length > 0 && <Notes title="O que pede atenção" notes={attention} />}
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">Suas metas continuam as mesmas.</p>
        <div className="flex flex-wrap gap-3">
          <Button className={`${BIG} ${ACCENT_BUTTON}`} onClick={onBack}>Voltar ao desafio</Button>
          {hasAttention && <Button variant="outline" className={BIG} onClick={onAttention}>Ver estratégias</Button>}
        </div>
      </div>
    </div>
  );
}

function Notes({ title, notes }: { title: string; notes: string[] }) {
  return (
    <section className="rounded-2xl border border-border p-5">
      <h2 className="text-lg font-semibold mb-2">{title}</h2>
      <ul className="flex flex-col gap-1.5">{notes.map(note => <li key={note}>{note}</li>)}</ul>
    </section>
  );
}

const SHARES = ['Um quarto do caminho.', 'Metade do caminho.', 'Três quartos do caminho.', 'Todos os dias conquistados.'];

interface MilestoneViewProps {
  milestones: { day: number; reward: string }[];
  /** Posição do marco alcançado. */
  index: number;
  onContinue: () => void;
}

export function MilestoneView({ milestones, index, onContinue }: MilestoneViewProps) {
  const { day, reward } = milestones[index];
  const next = milestones[index + 1];
  return (
    <section className={`max-w-md rounded-3xl p-6 flex flex-col gap-6 ${ACCENT}`}>
      <h1>
        <span className="block text-7xl font-extrabold tabular-nums">{day}</span>
        <span className="block text-xl font-bold">dias. {SHARES[index]}</span>
      </h1>
      {reward && (
        <div className="rounded-2xl bg-white text-[#073f63] p-5">
          <p className="text-sm">A recompensa que você escolheu</p>
          <p className="text-xl font-bold">{reward}</p>
        </div>
      )}
      {next && <p className="text-[#e0f1fb]">Próximo marco no dia {next.day}{next.reward && `: ${next.reward}`}.</p>}
      <Button className={`${BIG} bg-white text-[#0a5c8f] hover:bg-white/90`} onClick={onContinue}>Continuar</Button>
    </section>
  );
}
