import { useState } from 'react';
import type { Deck } from '../../types';
import { computeProgress, formatDate, formatMinutes } from '../../utils/challenge';
import { CHALLENGE_MODELS, draftToChallenge, findDraftProblem, WEEKDAYS, type ChallengeDraft } from '../../utils/challengeDraft';
import { goalInfo, goalText } from '../../utils/challengeGoals';
import { milestonesOf } from '../../utils/challengeInsights';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { AlertFields } from './AlertFields';
import { ExtraGoals } from './ExtraGoals';
import { BIG, CheckField, NumberField, ACCENT, ACCENT_BUTTON, Section, Toggle, ViewHeader } from './parts';

export function ChallengeModels({ onPick }: { onPick: (draft: ChallengeDraft) => void }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {CHALLENGE_MODELS.map(({ title, text, action, make }) => (
        <section key={title} className="rounded-2xl border border-border p-5 flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground flex-1">{text}</p>
          <Button variant="outline" aria-label={`${action}: ${title}`} className="h-11 rounded-xl cursor-pointer" onClick={() => onPick(make())}>
            {action}
          </Button>
        </section>
      ))}
    </div>
  );
}

interface ChallengeFormProps {
  draft: ChallengeDraft;
  decks: Deck[];
  onChange: (draft: ChallengeDraft) => void;
  onBack: () => void;
  onStart: () => Promise<void>;
}

export function ChallengeForm(props: ChallengeFormProps) {
  const [checking, setChecking] = useState(false);
  return checking
    ? <ChallengeReview {...props} onBack={() => setChecking(false)} />
    : <ChallengeFields {...props} onCheck={() => setChecking(true)} />;
}

/** Resumo do que foi escolhido, antes de começar. */
function ChallengeReview({ draft: d, decks, onBack, onStart }: ChallengeFormProps) {
  const [starting, setStarting] = useState(false);
  const [now] = useState(Date.now);
  const end = computeProgress(draftToChallenge(d, undefined, now), { sessions: [], phrases: [], reviewDays: [], practice: [] }, now).expectedEnd;

  const rows: [string, string][] = [
    ['Duração', `${d.days} dias, de ${formatDate(d.startDate)} a ${formatDate(end ?? d.startDate)}`],
    ['Assistir', `${formatMinutes(d.minMinutes)} por dia, ${d.totalHours} horas no total`],
    ['Dias seguidos', d.consecutive ? 'Sim, falhar um dia zera a contagem' : 'Não, falhar só adia o final']
  ];
  if (d.weekdays.length < 7) rows.push(['Dias planejados', d.weekdays.map(w => WEEKDAYS[w]).join(', ')]);
  if (d.minePhrases) {
    rows.push(['Frases', `${d.phrasesPerDay} por dia, ${d.totalPhrases} no total`]);
    rows.push(['Baralho das frases', decks.find(deck => deck.id === d.deckId)?.name ?? `Novo: ${d.name.trim()}`]);
  }
  if (d.trackReviews) rows.push(['Revisões', 'Em dia']);
  for (const goal of d.goals) rows.push([goalInfo(goal.kind).name, goalText(goal)]);
  if (d.minimumDayMinutes > 0) rows.push(['Dia mínimo', formatMinutes(d.minimumDayMinutes)]);
  const alerts = [
    d.trackReviews && d.alerts.reviewsOver > 0 && `Revisões acima de ${d.alerts.reviewsOver}`,
    d.alerts.pace && 'Atraso no ritmo',
    d.alerts.weekly && 'Resumo de domingo'
  ].filter(Boolean);
  if (alerts.length > 0) rows.push(['Avisos', alerts.join(', ')]);
  const rewards = milestonesOf(draftToChallenge(d, undefined, now)).filter(m => m.reward);
  if (rewards.length > 0) rows.push(['Recompensas', rewards.map(m => `Dia ${m.day}: ${m.reward}`).join(', ')]);
  if (d.startedBefore) {
    const { days, hours, phrases } = d.initial;
    rows.push(['Já feito antes', [`${days} dias`, `${hours}h`, ...(d.minePhrases ? [`${phrases} frases`] : [])].join(', ')]);
  }

  return (
    <div className="flex flex-col gap-6 max-w-xl">
      <ViewHeader title="Confira seu desafio" subtitle="Depois de começar, só você pode mudar estas metas." />
      <section className={`rounded-2xl p-6 ${ACCENT}`}>
        <h2 className="text-xl font-bold">{d.name.trim()}</h2>
        <dl className="mt-3 flex flex-col divide-y divide-white/25">
          {rows.map(([term, text]) => (
            <div key={term} className="py-3">
              <dt className="text-sm text-[#e0f1fb]">{term}</dt>
              <dd className="font-semibold">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="flex flex-wrap gap-3">
        <Button
          className={`${BIG} ${ACCENT_BUTTON}`}
          disabled={starting}
          onClick={() => { setStarting(true); void onStart().finally(() => setStarting(false)); }}
        >
          Começar desafio
        </Button>
        <Button variant="outline" className={BIG} onClick={onBack}>Voltar e ajustar</Button>
      </div>
    </div>
  );
}

function ChallengeFields({ draft: d, decks, onChange, onBack, onCheck }: ChallengeFormProps & { onCheck: () => void }) {
  const set = (changes: Partial<ChallengeDraft>) => onChange({ ...d, ...changes });
  const problem = findDraftProblem(d);
  const minimumTotal = d.days * d.minMinutes;

  return (
    <form className="flex flex-col gap-6 max-w-2xl" onSubmit={e => { e.preventDefault(); if (!problem) onCheck(); }}>
      <ViewHeader title="Criar desafio" subtitle="Depois de começar, só você pode mudar o que definir aqui." onBack={onBack} />

      <Section title="Nome e duração">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="challenge-name" className="text-sm font-semibold">Nome do desafio</label>
          <Input id="challenge-name" value={d.name} maxLength={60} onChange={e => set({ name: e.target.value })} className="h-11 text-base md:text-base" />
        </div>
        <div className="flex flex-wrap gap-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="challenge-start" className="text-sm font-semibold">Começa em</label>
            <Input id="challenge-start" type="date" value={d.startDate} onChange={e => set({ startDate: e.target.value })} className="h-11 w-44 text-base md:text-base" />
          </div>
          <NumberField label="Quantos dias" unit="dias" min={1} max={366} value={d.days} onChange={days => set({ days })} />
        </div>
        <div role="group" aria-label="Dias planejados" className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Dias planejados</span>
          <div className="grid grid-cols-7 gap-1.5 max-w-md">
            {WEEKDAYS.map((label, day) => {
              const on = d.weekdays.includes(day);
              return (
                <Toggle
                  key={label}
                  pressed={on}
                  className="px-0"
                  onClick={() => set({ weekdays: on ? d.weekdays.filter(w => w !== day) : [...d.weekdays, day].sort() })}
                >
                  {label}
                </Toggle>
              );
            })}
          </div>
          <p className="text-sm text-muted-foreground">Nos outros dias nada é cobrado, mas o que você fizer conta.</p>
        </div>
        <CheckField
          label="Os dias precisam ser seguidos"
          hint={d.consecutive ? 'Atenção: falhar um dia volta a contagem dos dias para zero.' : 'Desligado: falhar um dia só adia o final, sem perder nada.'}
          checked={d.consecutive}
          onChange={consecutive => set({ consecutive })}
        />
      </Section>

      <Section title="Assistir a filmes e séries">
        <p className="text-sm text-muted-foreground -mt-2">Conta pelo cronômetro ou registrando à mão.</p>
        <div className="flex flex-wrap gap-5">
          <NumberField label="Mínimo para o dia valer" unit="min" min={1} max={1440} value={d.minMinutes} onChange={minMinutes => set({ minMinutes })} />
          <NumberField label="Total de horas" unit="horas" max={5000} value={d.totalHours} onChange={totalHours => set({ totalHours })} />
        </div>
        {d.days > 0 && (
          <p className="text-sm text-muted-foreground">
            {d.totalHours * 60 > minimumTotal
              ? `Só o mínimo soma ${formatMinutes(minimumTotal)}. Para chegar a ${d.totalHours}h, a média precisa ser de ${formatMinutes(Math.ceil((d.totalHours * 60) / d.days))} por dia.`
              : `Cumprindo o mínimo todos os dias, você já chega às ${d.totalHours}h. Assistir mais soma horas, mas não adianta dias.`}
          </p>
        )}
        <CheckField
          label="Ter um dia mínimo"
          hint="Para dias ruins. Mantém sua sequência, mas não conta como dia completo."
          checked={d.minimumDayMinutes > 0}
          onChange={on => set({ minimumDayMinutes: on ? 10 : 0 })}
        />
        {d.minimumDayMinutes > 0 && (
          <NumberField
            label="Assistir pelo menos"
            unit="min"
            min={1}
            max={1440}
            value={d.minimumDayMinutes}
            onChange={minutes => set({ minimumDayMinutes: Math.max(1, minutes) })}
          />
        )}
      </Section>

      <Section title="Frases">
        <CheckField
          label="Minerar frases"
          hint="Conta no dia em que você guarda a frase. Frase repetida conta uma vez só."
          checked={d.minePhrases}
          onChange={minePhrases => set({ minePhrases })}
        />
        {d.minePhrases && (
          <>
            <div className="flex flex-wrap gap-5">
              <NumberField label="Frases por dia" unit="frases" min={1} max={200} value={d.phrasesPerDay} onChange={phrasesPerDay => set({ phrasesPerDay })} />
              <NumberField label="Total de frases" unit="frases" min={1} max={20000} value={d.totalPhrases} onChange={totalPhrases => set({ totalPhrases })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="challenge-deck" className="text-sm font-semibold">Baralho das frases</label>
              <select
                id="challenge-deck"
                value={d.deckId}
                onChange={e => set({ deckId: e.target.value })}
                className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-base"
              >
                <option value="">Novo: {d.name.trim() || 'nome do desafio'}</option>
                {decks.map(deck => <option key={deck.id} value={deck.id}>{deck.name}</option>)}
              </select>
              <p className="text-sm text-muted-foreground">Cada frase vira cartão aqui, com a série e o episódio como etiqueta, e entra na Leitura.</p>
            </div>
          </>
        )}
      </Section>

      <Section title="Revisões">
        <CheckField
          label="Manter as revisões em dia"
          hint="Marca os dias em que você zerou os cartões pendentes. Não impede o dia de contar."
          checked={d.trackReviews}
          onChange={trackReviews => set({ trackReviews })}
        />
      </Section>

      <ExtraGoals goals={d.goals} onChange={goals => set({ goals })} />

      <AlertFields
        alerts={d.alerts}
        onAlerts={alerts => set({ alerts })}
        milestones={d.milestones}
        onMilestones={milestones => set({ milestones })}
        days={d.days}
        trackReviews={d.trackReviews}
      />

      <Section title="Começou antes?">
        <CheckField label="Já fiz uma parte deste desafio" checked={d.startedBefore} onChange={startedBefore => set({ startedBefore })} />
        {d.startedBefore && (
          <div className="flex flex-wrap gap-5">
            <NumberField label="Dias já feitos" unit="dias" max={366} value={d.initial.days} onChange={days => set({ initial: { ...d.initial, days } })} />
            <NumberField label="Horas já assistidas" unit="horas" max={5000} value={d.initial.hours} onChange={hours => set({ initial: { ...d.initial, hours } })} />
            {d.minePhrases && (
              <NumberField label="Frases já mineradas" unit="frases" max={20000} value={d.initial.phrases} onChange={phrases => set({ initial: { ...d.initial, phrases } })} />
            )}
          </div>
        )}
      </Section>

      {problem && <p role="status" className="text-sm font-semibold text-destructive">{problem}</p>}
      <Button type="submit" disabled={!!problem} className={`${BIG} ${ACCENT_BUTTON} self-start`}>Conferir desafio</Button>
    </form>
  );
}
