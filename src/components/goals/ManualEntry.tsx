import { useState } from 'react';
import type { MediaRef, WatchSession } from '../../types';
import { addDays, formatMinutes } from '../../utils/challenge';
import { isValidMedia, recentMedia } from '../../utils/watchTimer';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { BIG, Choices, MediaFields, NumberField, PlaceChoice, ACCENT_BUTTON, ViewHeader } from './parts';

type When = 'today' | 'yesterday' | 'other';

interface ManualEntryProps {
  sessions: WatchSession[];
  /** Primeiro dia do desafio; antes dele nada conta. */
  startDate: string;
  today: string;
  /** Abre com "Ontem" já escolhido. */
  forYesterday: boolean;
  onBack: () => void;
  onSave: (session: WatchSession) => Promise<void>;
}

/** Registro do que foi assistido sem o cronômetro. */
export function ManualEntry({ sessions, startDate, today, forYesterday, onBack, onSave }: ManualEntryProps) {
  const [media, setMedia] = useState<MediaRef>({ title: '', kind: 'series', season: 1, episode: 1 });
  const [when, setWhen] = useState<When>(forYesterday ? 'yesterday' : 'today');
  const [otherDate, setOtherDate] = useState(today);
  const [place, setPlace] = useState<WatchSession['place']>('tv');
  const [minutes, setMinutes] = useState(45);
  const [saving, setSaving] = useState(false);

  const yesterday = addDays(today, -1);
  const date = when === 'today' ? today : when === 'yesterday' ? yesterday : otherDate;
  const validDate = !!date && date >= startDate && date <= today;
  const ready = isValidMedia(media) && minutes > 0 && validDate;
  const days: [When, string][] = [['today', 'Hoje'], ['yesterday', 'Ontem'], ['other', 'Outro dia']];

  const save = () => {
    const now = Date.now();
    setSaving(true);
    void onSave({
      ...media, title: media.title.trim(), id: crypto.randomUUID(), place, source: 'manual', date, minutes, createdAt: now, updatedAt: now
    }).finally(() => setSaving(false));
  };

  return (
    <form className="flex flex-col gap-6 max-w-md" onSubmit={e => { e.preventDefault(); if (ready && !saving) save(); }}>
      <ViewHeader title="Registrar o que assisti" onBack={onBack} />
      <MediaFields value={media} onChange={setMedia} suggestions={recentMedia(sessions)} />
      {/* No primeiro dia do desafio não há outro dia para registrar */}
      {startDate < today && <Choices label="Dia" options={days} value={when} onChange={setWhen} />}
      {when === 'other' && (
        <Input
          aria-label="Data" type="date" min={startDate} max={today} value={otherDate}
          onChange={e => setOtherDate(e.target.value)} className="h-11 w-44 text-base md:text-base"
        />
      )}
      {!validDate && <p role="status" className="text-sm font-semibold text-destructive">Escolha um dia entre o início do desafio e hoje.</p>}
      <PlaceChoice value={place} onChange={setPlace} />
      <div className="flex flex-col gap-2">
        <NumberField
          label="Quanto tempo" unit={minutes >= 60 ? `min (${formatMinutes(minutes)})` : 'min'}
          min={1} max={1440} value={minutes} onChange={setMinutes}
        />
        <div className="flex flex-wrap gap-2">
          {[20, 45, 60, 90, 120].map(value => (
            <Button key={value} type="button" variant="outline" className="h-11 rounded-xl cursor-pointer" onClick={() => setMinutes(value)}>
              {formatMinutes(value)}
            </Button>
          ))}
        </div>
      </div>
      <Button type="submit" disabled={!ready || saving} className={`${BIG} ${ACCENT_BUTTON}`}>Salvar</Button>
    </form>
  );
}
