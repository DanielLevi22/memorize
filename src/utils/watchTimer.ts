import type { MediaRef, WatchSession } from '../types';

const STORAGE_KEY = 'memorize_watch_timer';

/** Sem pausa por este tempo, o app pergunta se o usuário ainda está assistindo. */
export const FORGOTTEN_AFTER_MS = 4 * 60 * 60_000;

export const PLACES: [WatchSession['place'], string][] = [['tv', 'TV'], ['computer', 'Computador'], ['phone', 'Celular']];
export const PLACE_TEXT: Record<WatchSession['place'], string> = { tv: 'na TV', computer: 'no computador', phone: 'no celular' };

/** Título preenchido e, em séries, temporada e episódio informados. */
export const isValidMedia = (media: MediaRef) =>
  !!media.title.trim() && (media.kind === 'movie' || (!!media.season && !!media.episode));

/** Títulos já assistidos, do mais recente para o mais antigo, com o próximo episódio de cada série. */
export function recentMedia(sessions: WatchSession[]): MediaRef[] {
  const byTitle = new Map<string, MediaRef>();
  for (const { title, kind, season, episode } of [...sessions].sort((a, b) => b.createdAt - a.createdAt)) {
    const key = title.toLowerCase();
    if (byTitle.has(key)) continue;
    byTitle.set(key, kind === 'series' ? { title, kind, season, episode: (episode ?? 0) + 1 } : { title, kind });
  }
  return [...byTitle.values()];
}

export interface TimerNote {
  id: string;
  text: string;
  at: number;
}

/**
 * Cronômetro de quem assiste na TV.
 *
 * Guarda horários, e não segundos contados: assim ele continua certo com o celular bloqueado, com o
 * app fechado ou depois de recarregar a página.
 */
export interface WatchTimer {
  id: string;
  media: MediaRef;
  place: WatchSession['place'];
  startedAt: number;
  /** Períodos já encerrados. */
  segments: { start: number; end: number }[];
  /** Início do período atual; ausente quando está pausado. */
  runningSince?: number;
  /** Correções feitas com os botões de 5 minutos. */
  adjustMs: number;
  notes: TimerNote[];
  /** O usuário tocou em Terminei e está conferindo o resumo. */
  finishing?: boolean;
  /** Última vez em que o usuário confirmou que ainda assistia. */
  confirmedAt?: number;
}

export function readTimer(): WatchTimer | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

export function writeTimer(timer: WatchTimer | null) {
  if (timer) localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
  else localStorage.removeItem(STORAGE_KEY);
}

export function startTimer(media: MediaRef, place: WatchSession['place'], now: number): WatchTimer {
  return { id: crypto.randomUUID(), media, place, startedAt: now, segments: [], runningSince: now, adjustMs: 0, notes: [] };
}

const played = (timer: WatchTimer, now: number) =>
  timer.segments.reduce((sum, s) => sum + s.end - s.start, 0)
  + (timer.runningSince === undefined ? 0 : Math.max(0, now - timer.runningSince));

export const elapsedMs = (timer: WatchTimer, now: number) => Math.max(0, played(timer, now) + timer.adjustMs);

export function pauseTimer(timer: WatchTimer, now: number): WatchTimer {
  if (timer.runningSince === undefined) return timer;
  return { ...timer, segments: [...timer.segments, { start: timer.runningSince, end: now }], runningSince: undefined };
}

export const resumeTimer = (timer: WatchTimer, now: number): WatchTimer =>
  ({ ...timer, runningSince: timer.runningSince ?? now, confirmedAt: now });

/** Soma ou tira tempo, sem deixar o total negativo. */
export const adjustTimer = (timer: WatchTimer, deltaMs: number, now: number): WatchTimer =>
  ({ ...timer, adjustMs: Math.max(-played(timer, now), timer.adjustMs + deltaMs) });

export const isForgotten = (timer: WatchTimer, now: number) =>
  timer.runningSince !== undefined && now - Math.max(timer.runningSince, timer.confirmedAt ?? 0) > FORGOTTEN_AFTER_MS;

/**
 * Ajusta os períodos para somarem `targetMs`. Tempo a menos sai do fim (parou antes de avisar) e tempo
 * a mais entra antes do começo (demorou a ligar o cronômetro).
 */
export function fitSegments(segments: { start: number; end: number }[], targetMs: number) {
  const fitted: { start: number; end: number }[] = [];
  let left = targetMs;
  for (const { start, end } of segments) {
    if (left <= 0) break;
    const length = Math.min(end - start, left);
    fitted.push({ start, end: start + length });
    left -= length;
  }
  if (left > 0 && fitted.length > 0) fitted[0] = { ...fitted[0], start: fitted[0].start - left };
  return fitted;
}

/** Registro que será salvo, com o tempo do cronômetro ou o corrigido pelo usuário. */
export function timerToSession(timer: WatchTimer, now: number, targetMs = elapsedMs(timer, now)): WatchSession {
  return {
    ...timer.media,
    id: timer.id,
    place: timer.place,
    source: 'timer',
    segments: fitSegments(pauseTimer(timer, now).segments, targetMs),
    createdAt: timer.startedAt,
    updatedAt: now
  };
}
