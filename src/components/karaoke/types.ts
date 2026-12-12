/**
 * Formas de obter a letra, apresentadas em abas.
 *
 * A ordem reflete a cascata recomendada: letra já sincronizada por pessoas primeiro,
 * transcrição automática depois, e trabalho manual por último. Antes os três blocos
 * ficavam empilhados na mesma tela, competindo por atenção.
 */
export const LYRICS_SOURCE_TABS = [
  { value: 'buscar', label: 'Buscar Letra', icon: 'music' },
  { value: 'transcrever', label: 'Transcrever', icon: 'sparkles' },
  { value: 'manual', label: 'Manual & LRC', icon: 'settings' }
] as const;

export type LyricsSourceTab = typeof LYRICS_SOURCE_TABS[number]['value'];

export interface FeedbackBalloon {
  id: string;
  text: string;
  colorClass: string;
  xOffset: number;
}

/** Como a letra aparece no estúdio. */
export type LyricsViewMode = 'normal' | 'reading' | 'playback' | 'pronunciation';
