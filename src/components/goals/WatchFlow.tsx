import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { MediaRef, WatchSession } from '../../types';
import { episodeLabel, formatMinutes, mediaLabel, type ChallengeProgress } from '../../utils/challenge';
import { toLocalDateStr } from '../../utils/localDate';
import {
  adjustTimer, elapsedMs, FORGOTTEN_AFTER_MS, isForgotten, isValidMedia, pauseTimer, PLACE_TEXT, recentMedia, resumeTimer, startTimer,
  timerToSession, type TimerNote, type WatchTimer
} from '../../utils/watchTimer';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { BIG, CheckField, MediaFields, NumberField, PlaceChoice, ACCENT, ACCENT_BUTTON, useNow, ViewHeader } from './parts';

const MINUTE = 60_000;

function formatClock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const clock = [Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  return hours > 0 ? `${hours}:${clock}` : clock;
}

/** Botão destrutivo que pede um segundo toque. */
function DiscardButton({ label, className, onDiscard }: { label: string; className: string; onDiscard: () => void }) {
  const [asked, setAsked] = useState(false);
  return (
    <Button variant="ghost" className={className} onClick={() => asked ? onDiscard() : setAsked(true)}>
      {asked ? 'Toque de novo para descartar' : label}
    </Button>
  );
}

interface WatchFlowProps {
  timer: WatchTimer | null;
  setTimer: (timer: WatchTimer | null) => void;
  sessions: WatchSession[];
  /** Progresso como ficaria com a sessão informada. */
  progressWith: (session: WatchSession | null, now: number) => ChallengeProgress;
  collectsPhrases: boolean;
  onBack: () => void;
  onManual: () => void;
  onSave: (session: WatchSession | null, notes: TimerNote[]) => Promise<void>;
}

/** Assistir na TV: escolher o título, cronometrar e conferir o resumo. */
export function WatchFlow(props: WatchFlowProps) {
  if (!props.timer) return <ChooseTitle {...props} />;
  if (props.timer.finishing) return <Finish {...props} timer={props.timer} />;
  return <RunningTimer {...props} timer={props.timer} />;
}

function ChooseTitle({ setTimer, sessions, progressWith, onBack, onManual }: WatchFlowProps) {
  const suggestions = recentMedia(sessions);
  const [media, setMedia] = useState<MediaRef>(suggestions[0] ?? { title: '', kind: 'series', season: 1, episode: 1 });
  const [place, setPlace] = useState<WatchSession['place']>('tv');
  const { today } = progressWith(null, useNow(30_000));
  const left = Math.ceil(today.rules.minMinutes - today.minutes);
  return (
    <form
      className="flex flex-col gap-6 max-w-md"
      onSubmit={e => {
        e.preventDefault();
        if (isValidMedia(media)) setTimer(startTimer({ ...media, title: media.title.trim() }, place, Date.now()));
      }}
    >
      <ViewHeader
        title="O que você vai assistir?"
        subtitle={left > 0 ? `Faltam ${formatMinutes(left)} para o dia contar.` : 'O dia já vale. O que assistir a mais soma nas horas.'}
        onBack={onBack}
      />
      <MediaFields value={media} onChange={setMedia} suggestions={suggestions} />
      <PlaceChoice value={place} onChange={setPlace} />
      <div className="flex flex-col gap-3">
        <Button type="submit" disabled={!isValidMedia(media)} className={`${BIG} ${ACCENT_BUTTON}`}>Dei play, começar</Button>
        <Button type="button" variant="outline" className={BIG} onClick={onManual}>Já assisti, só registrar</Button>
      </div>
    </form>
  );
}

type StepProps = WatchFlowProps & { timer: WatchTimer };

function RunningTimer({ timer, setTimer, progressWith, collectsPhrases }: StepProps) {
  const now = useNow(1000);
  const [note, setNote] = useState('');
  const { media, place, notes } = timer;
  const elapsed = elapsedMs(timer, now);
  const { today } = progressWith(timerToSession(timer, now), now);
  const paused = timer.runningSince === undefined;
  const finish = () => setTimer({ ...pauseTimer(timer, Date.now()), finishing: true });

  if (isForgotten(timer, now)) {
    const started = new Date(timer.startedAt);
    const time = started.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const day = toLocalDateStr(started) === toLocalDateStr(now) ? 'hoje' : `dia ${started.toLocaleDateString('pt-BR')}`;
    return (
      <div className="flex flex-col gap-6 max-w-md">
        <ViewHeader title="Você ainda está assistindo?" subtitle={`O cronômetro está ligado há ${formatMinutes(elapsed / MINUTE)}. Nada foi salvo ainda.`} />
        <section className="rounded-2xl bg-muted p-5">
          <p className="font-semibold">{mediaLabel(media)}</p>
          <p className="text-sm text-muted-foreground">Começou às {time}, {day}</p>
        </section>
        <div className="flex flex-col gap-3">
          <Button className={`${BIG} ${ACCENT_BUTTON}`} onClick={finish}>Parei antes: corrigir o tempo</Button>
          <Button variant="outline" className={BIG} onClick={() => setTimer({ ...timer, confirmedAt: Date.now() })}>Sim, ainda estou assistindo</Button>
          <DiscardButton label="Descartar esta sessão" className={`${BIG} text-destructive`} onDiscard={() => setTimer(null)} />
        </div>
      </div>
    );
  }

  const goal = today.rules.minMinutes;
  const radius = 88;
  const around = 2 * Math.PI * radius;
  const darkButton = 'h-12 rounded-xl px-4 text-base font-semibold cursor-pointer border-[#4b6475] bg-transparent text-white hover:bg-white/10';

  return (
    <section className="max-w-md rounded-3xl bg-[#07141d] text-white p-6 flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-bold">{media.title}</h1>
        <p className="text-sm text-[#b7c9d5]">
          {media.kind === 'series' ? `Temporada ${media.season}, episódio ${media.episode}` : 'Filme'}, {PLACE_TEXT[place]}
        </p>
      </header>
      <div className="relative mx-auto size-56">
        <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="100" cy="100" r={radius} fill="none" stroke="#1d3443" strokeWidth="10" />
          {today.minutes > 0 && (
            <circle
              cx="100" cy="100" r={radius} fill="none" stroke="#62bdf0" strokeWidth="10" strokeLinecap="round"
              strokeDasharray={around} strokeDashoffset={around * (1 - Math.min(1, today.minutes / goal))}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span role="timer" className="text-5xl font-bold tabular-nums">{formatClock(elapsed)}</span>
          <span className="mt-1 text-sm text-[#b7c9d5]">
            {today.won ? `Hoje: ${formatMinutes(today.minutes)}. O dia já vale` : `Hoje: ${Math.floor(today.minutes)} de ${goal} min`}
          </span>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_1.4fr_1fr] gap-2">
        <Button className={darkButton} onClick={() => setTimer(adjustTimer(timer, -5 * MINUTE, Date.now()))}>-5 min</Button>
        <Button
          className="h-12 rounded-xl text-base font-semibold cursor-pointer bg-white text-[#07141d] hover:bg-white/90"
          onClick={() => setTimer(paused ? resumeTimer(timer, Date.now()) : pauseTimer(timer, Date.now()))}
        >
          {paused ? <><Play /> Continuar</> : <><Pause /> Pausar</>}
        </Button>
        <Button className={darkButton} onClick={() => setTimer(adjustTimer(timer, 5 * MINUTE, Date.now()))}>+5 min</Button>
      </div>
      {collectsPhrases && (
        <form
          className="flex flex-col gap-2"
          onSubmit={e => {
            e.preventDefault();
            if (!note.trim()) return;
            setTimer({ ...timer, notes: [...notes, { id: crypto.randomUUID(), text: note.trim(), at: Date.now() }] });
            setNote('');
          }}
        >
          <label htmlFor="watch-note" className="text-sm font-semibold">Ouviu uma frase boa?</label>
          <div className="flex gap-2">
            <Input
              id="watch-note" value={note} maxLength={500} autoComplete="off" placeholder="Anote em inglês"
              onChange={e => setNote(e.target.value)}
              className="h-12 rounded-xl border-[#4b6475] bg-[#0e212d] dark:bg-[#0e212d] text-base md:text-base placeholder:text-[#9db3c1]"
            />
            <Button type="submit" className={darkButton}>Anotar</Button>
          </div>
          {notes.length > 0 && (
            <p role="status" className="text-sm text-[#b7c9d5]">
              {notes.length} {notes.length === 1 ? 'anotada' : 'anotadas'}. Última: {notes[notes.length - 1].text}
            </p>
          )}
        </form>
      )}
      <div className="flex flex-col gap-3">
        <p className="text-center text-sm text-[#b7c9d5]">
          {paused ? 'Pausado. O tempo parou.' : 'Pode bloquear o celular: o tempo continua contando.'}
        </p>
        <Button className="h-12 rounded-xl text-base font-bold cursor-pointer bg-[#62bdf0] text-[#07141d] hover:bg-[#8acdf4]" onClick={finish}>Terminei</Button>
      </div>
    </section>
  );
}

function Finish({ timer, setTimer, progressWith, onSave }: StepProps) {
  const [now] = useState(Date.now);
  const measured = Math.floor(elapsedMs(timer, now) / MINUTE);
  // Tempo demais costuma ser cronômetro esquecido: começa já na correção
  const [correcting, setCorrecting] = useState(measured * MINUTE >= FORGOTTEN_AFTER_MS);
  const [minutes, setMinutes] = useState(measured);
  const [typed, setTyped] = useState(measured);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Sem correção, mantém os segundos que o cronômetro contou
  const sessionOf = (value: number) => timerToSession(timer, now, value === measured ? undefined : value * MINUTE);
  const use = (value: number) => {
    setMinutes(value);
    setTyped(value);
    setCorrecting(false);
  };

  if (correcting) {
    const { today } = progressWith(sessionOf(typed), now);
    return (
      <div className="flex flex-col gap-6 max-w-md">
        <ViewHeader title="Quanto você assistiu?" subtitle={`O cronômetro marcou ${formatMinutes(measured)}.`} />
        <NumberField label="Tempo assistido" unit={typed >= 60 ? `min (${formatMinutes(typed)})` : 'min'} max={1440} value={typed} onChange={setTyped} />
        <p className="text-sm text-muted-foreground">
          Com {formatMinutes(typed)}, hoje fecha em {formatMinutes(today.minutes)}.{' '}
          {today.won ? 'O dia vale.' : `Faltam ${formatMinutes(Math.ceil(today.rules.minMinutes - today.minutes))} para o dia valer.`}
        </p>
        <div className="flex flex-col gap-3">
          <Button className={`${BIG} ${ACCENT_BUTTON}`} onClick={() => use(typed)}>Usar {formatMinutes(typed)}</Button>
          {typed !== measured && <Button variant="outline" className={BIG} onClick={() => use(measured)}>Manter {formatMinutes(measured)}</Button>}
        </div>
      </div>
    );
  }

  const before = progressWith(null, now);
  const after = progressWith(sessionOf(minutes), now);
  const { today, watchDays } = after;
  const kept = timer.notes.filter(n => !skipped.includes(n.id));
  const empty = minutes === 0 && kept.length === 0;
  const outline = `${BIG} border-white/60 text-white hover:bg-white/10 hover:text-white dark:hover:bg-white/10`;

  return (
    <section className={`max-w-md rounded-3xl p-6 flex flex-col gap-6 ${ACCENT}`}>
      <header>
        {watchDays > before.watchDays ? (
          <h1>
            <span className="block text-7xl font-extrabold tabular-nums">{watchDays}</span>
            <span className="block text-xl font-bold">{watchDays === 1 ? 'dia conquistado' : 'dias conquistados'}</span>
          </h1>
        ) : (
          <h1 className="text-2xl font-bold">
            {today.won ? 'Mais tempo no seu desafio' : `Faltam ${formatMinutes(Math.ceil(today.rules.minMinutes - today.minutes))} para o dia valer`}
          </h1>
        )}
        <p className="mt-2 text-[#e0f1fb]">
          Você assistiu {formatMinutes(minutes)} agora ({[timer.media.title, episodeLabel(timer.media)].filter(Boolean).join(', ')}). Hoje soma {formatMinutes(today.minutes)}.
        </p>
      </header>
      {timer.notes.length > 0 && (
        <div className="rounded-2xl bg-background text-foreground p-4 flex flex-col gap-3">
          <h2 className="font-semibold">Frases que você anotou</h2>
          {timer.notes.map(n => (
            <CheckField
              key={n.id}
              label={n.text}
              checked={!skipped.includes(n.id)}
              onChange={on => setSkipped(on ? skipped.filter(id => id !== n.id) : [...skipped, n.id])}
            />
          ))}
        </div>
      )}
      <div className="flex flex-col gap-3">
        {empty && <p className="text-sm text-[#e0f1fb]">Menos de 1 minuto ainda não é um registro.</p>}
        <Button
          className={`${BIG} bg-white text-[#0a5c8f] hover:bg-white/90`}
          disabled={saving || empty}
          onClick={() => { setSaving(true); void onSave(minutes > 0 ? sessionOf(minutes) : null, kept).finally(() => setSaving(false)); }}
        >
          {kept.length > 0 ? `Salvar com ${kept.length} ${kept.length === 1 ? 'frase' : 'frases'}` : 'Salvar'}
        </Button>
        <Button variant="ghost" className={outline} onClick={() => setCorrecting(true)}>Corrigir o tempo</Button>
        <Button variant="ghost" className={outline} onClick={() => setTimer({ ...resumeTimer(timer, Date.now()), finishing: false })}>Voltar a assistir</Button>
        <DiscardButton label="Descartar" className={outline} onDiscard={() => setTimer(null)} />
      </div>
    </section>
  );
}
