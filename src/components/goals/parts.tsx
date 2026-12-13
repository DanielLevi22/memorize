import { useEffect, useId, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { MediaRef } from '../../types';
import { PLACES } from '../../utils/watchTimer';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { Input } from '../ui/input';

/** Azul, a cor do desafio. */
export const ACCENT = 'bg-[#0a5c8f] text-white';
export const ACCENT_BUTTON = `${ACCENT} hover:bg-[#084b75]`;
/** Alvo de toque confortável: estas telas são usadas no celular, no escuro, vendo TV. */
export const BIG = 'h-12 rounded-xl px-5 text-base font-semibold cursor-pointer';
const CHOSEN = `${ACCENT_BUTTON} hover:text-white border-[#0a5c8f] dark:bg-[#0a5c8f] dark:hover:bg-[#084b75]`;

/** Hora atual, atualizada no intervalo pedido e sempre que o app volta a ficar visível. */
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const interval = setInterval(update, intervalMs);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, [intervalMs]);
  return now;
}

export function ViewHeader({ title, subtitle, onBack }: { title: string; subtitle?: string; onBack?: () => void }) {
  return (
    <header className="flex flex-col gap-2">
      {onBack && (
        <Button type="button" variant="ghost" aria-label="Voltar" className="-ml-3 size-11 cursor-pointer" onClick={onBack}>
          <ArrowLeft className="size-5" />
        </Button>
      )}
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">{title}</h1>
      {subtitle && <p className="text-sm sm:text-base text-muted-foreground">{subtitle}</p>}
    </header>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border p-5 flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

interface NumberFieldProps {
  label: string;
  unit?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max: number;
}

/** Campo numérico que pode ficar vazio durante a digitação; vazio vale 0. */
export function NumberField({ label, unit, value, onChange, min = 0, max }: NumberFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value === 0 && min > 0 ? '' : value}
          onFocus={e => e.target.select()}
          onChange={e => onChange(Math.min(max, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
          className="h-11 w-24 text-base md:text-base"
        />
        {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
      </div>
    </div>
  );
}

interface CheckFieldProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function CheckField({ label, hint, checked, onChange }: CheckFieldProps) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={value => onChange(value === true)}
        className="mt-0.5 size-5 bg-background border-input data-[state=checked]:bg-[#0a5c8f] data-[state=checked]:border-[#0a5c8f]"
      />
      <label htmlFor={id} className="cursor-pointer min-w-0">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted-foreground">{hint}</span>}
      </label>
    </div>
  );
}

interface ToggleProps {
  pressed: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}

export function Toggle({ pressed, onClick, className = 'px-4', children }: ToggleProps) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={pressed}
      className={`h-11 rounded-xl cursor-pointer ${className} ${pressed ? CHOSEN : ''}`}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

interface ChoicesProps<T extends string> {
  label: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}

export function Choices<T extends string>({ label, options, value, onChange }: ChoicesProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map(([key, text]) => (
          <Toggle key={key} pressed={value === key} onClick={() => onChange(key)}>{text}</Toggle>
        ))}
      </div>
    </div>
  );
}

export function PlaceChoice({ value, onChange }: { value: typeof PLACES[number][0]; onChange: (value: typeof PLACES[number][0]) => void }) {
  return <Choices label="Onde" options={PLACES} value={value} onChange={onChange} />;
}

export function Meter({ label, value, max, accent }: { label: string; value: number; max: number; accent?: boolean }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(max, Math.floor(value))}
      className="h-2.5 rounded-full bg-muted overflow-hidden"
    >
      <div
        className={`h-full rounded-full ${accent ? 'bg-[#0a5c8f] dark:bg-[#62bdf0]' : 'bg-foreground'}`}
        style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 100}%` }}
      />
    </div>
  );
}

interface MediaFieldsProps {
  value: MediaRef;
  onChange: (media: MediaRef) => void;
  suggestions: MediaRef[];
}

/** Título e, para séries, temporada e episódio. */
export function MediaFields({ value, onChange, suggestions }: MediaFieldsProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-4">
      {suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          {suggestions.slice(0, 3).map(media => {
            const selected = media.title === value.title;
            return (
              <button
                key={media.title}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange(media)}
                className={`rounded-xl border p-3.5 text-left cursor-pointer ${
                  selected ? 'border-[#0a5c8f] bg-[#0a5c8f]/10 dark:border-[#62bdf0]' : 'border-border hover:bg-muted'
                }`}
              >
                <span className="block font-semibold">{media.title}</span>
                <span className="block text-sm text-muted-foreground">
                  {media.kind === 'series' ? `Continuar: temporada ${media.season}, episódio ${media.episode}` : 'Filme'}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-semibold">
          {suggestions.length > 0 ? 'Ou escreva outro título' : 'Filme ou série'}
        </label>
        <Input
          id={id}
          value={value.title}
          maxLength={120}
          autoComplete="off"
          placeholder="Nome do filme ou da série"
          onChange={e => onChange({ ...value, title: e.target.value })}
          className="h-11 text-base md:text-base"
        />
      </div>
      <Choices
        label="Tipo"
        options={[['series', 'Série'], ['movie', 'Filme']]}
        value={value.kind}
        onChange={kind => onChange(kind === 'series' ? { title: value.title, kind, season: 1, episode: 1 } : { title: value.title, kind })}
      />
      {value.kind === 'series' && (
        <div className="flex gap-4">
          <NumberField label="Temporada" min={1} max={99} value={value.season ?? 1} onChange={season => onChange({ ...value, season })} />
          <NumberField label="Episódio" min={1} max={999} value={value.episode ?? 1} onChange={episode => onChange({ ...value, episode })} />
        </div>
      )}
    </div>
  );
}
