import type { ChallengeGoal } from '../../types';
import { GOAL_GROUPS, goalInfo, PERIODS } from '../../utils/challengeGoals';
import { Choices, NumberField, Section, Toggle } from './parts';

interface ExtraGoalsProps {
  goals: ChallengeGoal[];
  onChange: (goals: ChallengeGoal[]) => void;
}

/** Escolha das metas de outras funções do app, na criação e na edição. */
export function ExtraGoals({ goals, onChange }: ExtraGoalsProps) {
  const update = (kind: ChallengeGoal['kind'], changes: Partial<ChallengeGoal>) =>
    onChange(goals.map(g => g.kind === kind ? { ...g, ...changes } : g));

  return (
    <Section title="Mais metas do app">
      <p className="text-sm text-muted-foreground -mt-2">
        Toque no que quer incluir e diga quanto. Cada uma conta sozinha quando você usa a função e não impede o dia de contar.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {GOAL_GROUPS.map(({ title, goals: options }) => (
          <div key={title} role="group" aria-label={title} className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{title}</span>
            <div className="flex flex-wrap gap-2">
              {options.map(({ kind, name, start }) => {
                const on = goals.some(g => g.kind === kind);
                return (
                  <Toggle
                    key={kind}
                    pressed={on}
                    onClick={() => onChange(on ? goals.filter(g => g.kind !== kind) : [...goals, { kind, ...start }])}
                  >
                    {name}
                  </Toggle>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {goals.length > 0 && (
        <div className="flex flex-col divide-y divide-border border-t border-border">
          {goals.map(({ kind, amount, period }) => {
            const { name, hint, unit } = goalInfo(kind);
            return (
              <div key={kind} role="group" aria-label={name} className="py-4 last:pb-0 flex flex-col gap-3">
                <div>
                  <h3 className="font-semibold">{name}</h3>
                  <p className="text-sm text-muted-foreground">{hint}</p>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-3">
                  <NumberField
                    label="Quanto"
                    unit={unit[amount === 1 ? 0 : 1]}
                    min={1}
                    max={20000}
                    value={amount}
                    onChange={value => update(kind, { amount: value })}
                  />
                  <Choices label="Quando" options={PERIODS} value={period} onChange={value => update(kind, { period: value })} />
                </div>
              </div>
            );
          })}
        </div>
      )}
      {goals.some(g => g.period === 'total') && (
        <p className="text-sm text-muted-foreground">O desafio só termina quando as metas marcadas como "No desafio" também estiverem cumpridas.</p>
      )}
    </Section>
  );
}
