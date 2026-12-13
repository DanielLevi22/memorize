import type { ChallengeAlerts } from '../../types';
import { milestoneDays } from '../../utils/challengeInsights';
import { Input } from '../ui/input';
import { CheckField, NumberField, Section } from './parts';

interface AlertFieldsProps {
  alerts: ChallengeAlerts;
  onAlerts: (alerts: ChallengeAlerts) => void;
  /** Recompensas dos quatro marcos; `undefined` desliga. */
  milestones: string[] | undefined;
  onMilestones: (milestones: string[] | undefined) => void;
  days: number;
  trackReviews: boolean;
}

/** Avisos e marcos, usados ao criar e ao editar o desafio. */
export function AlertFields({ alerts, onAlerts, milestones, onMilestones, days, trackReviews }: AlertFieldsProps) {
  return (
    <>
      <Section title="Avisos e estratégias">
        <p className="text-sm text-muted-foreground -mt-2">
          O app avisa quando algo sai do esperado e sugere o que fazer. Ele nunca muda suas metas nem suas configurações.
        </p>
        {trackReviews && (
          <CheckField
            label="Revisões acumulando"
            hint="Avisa quando os cartões pendentes passam do número que você escolher."
            checked={alerts.reviewsOver > 0}
            onChange={on => onAlerts({ ...alerts, reviewsOver: on ? 60 : 0 })}
          />
        )}
        {trackReviews && alerts.reviewsOver > 0 && (
          <NumberField
            label="Avisar acima de"
            unit="cartões"
            min={1}
            max={9999}
            value={alerts.reviewsOver}
            onChange={value => onAlerts({ ...alerts, reviewsOver: Math.max(1, value) })}
          />
        )}
        <CheckField
          label="Atrás do ritmo"
          hint="Avisa quando horas, dias ou frases ficam abaixo do planejado."
          checked={alerts.pace}
          onChange={pace => onAlerts({ ...alerts, pace })}
        />
        <CheckField
          label="Resumo da semana"
          hint="Todo domingo, com o que foi bem e o que pede atenção."
          checked={alerts.weekly}
          onChange={weekly => onAlerts({ ...alerts, weekly })}
        />
      </Section>

      {days >= 4 && (
        <Section title="Marcos">
          <CheckField
            label="Marcos com recompensa"
            hint="Você escolhe o prêmio de cada etapa. Pode deixar em branco."
            checked={!!milestones}
            onChange={on => onMilestones(on ? ['', '', '', ''] : undefined)}
          />
          {milestones && (
            <div className="grid gap-4 sm:grid-cols-2">
              {milestoneDays(days).map((day, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <label htmlFor={`milestone-${i}`} className="text-sm font-semibold">Dia {day}</label>
                  <Input
                    id={`milestone-${i}`}
                    value={milestones[i] || ''}
                    maxLength={80}
                    placeholder={['Ex.: jantar fora', 'Ex.: um livro novo', 'Ex.: ir ao cinema', 'Ex.: uma viagem curta'][i]}
                    onChange={e => onMilestones(milestones.map((reward, at) => at === i ? e.target.value : reward))}
                    className="h-11 text-base md:text-base"
                  />
                </div>
              ))}
            </div>
          )}
        </Section>
      )}
    </>
  );
}
