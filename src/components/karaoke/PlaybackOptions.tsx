import type React from 'react';
import { Headphones, Volume2, Sparkles } from 'lucide-react';
import type { AudioTrack } from '../../types';
import type { LyricsViewMode } from './types';

interface PlaybackOptionsProps {
  transcriptionViewMode: LyricsViewMode;
  toggleVocalReduction: (active: boolean) => void;
  isVocalReductionActive: boolean;
  activeTrack: AudioTrack;
  toggleIaInstrumental: (active: boolean) => void;
  isIaInstrumentalActive: boolean;
  isProcessingCloudSeparation: boolean;
  cloudSeparationMessage: string;
  cloudSeparationProgress: number;
  handleStartCloudVocalSeparation: () => Promise<void>;
}

/** Redução de vocal, instrumental e velocidade. */
export const PlaybackOptions: React.FC<PlaybackOptionsProps> = ({
  transcriptionViewMode,
  toggleVocalReduction,
  isVocalReductionActive,
  activeTrack,
  toggleIaInstrumental,
  isIaInstrumentalActive,
  isProcessingCloudSeparation,
  cloudSeparationMessage,
  cloudSeparationProgress,
  handleStartCloudVocalSeparation,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
      {transcriptionViewMode === 'pronunciation' ? (
        <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 px-3 py-1.5 rounded-xl text-[10px] font-black shadow-sm">
          <Headphones size={12} className="shrink-0 animate-bounce" />
          <span>Use fones — evite captar a caixa de som!</span>
        </div>
      ) : null}

      <div className="flex items-center gap-1.5 bg-muted/40 border border-border/30 rounded-xl p-1">
        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/50 px-1.5 select-none hidden sm:block">
          Voz
        </span>
        <div className="w-px h-4 bg-border/40 hidden sm:block" />

        <button
          type="button"
          onClick={() => toggleVocalReduction(!isVocalReductionActive)}
          title="Atenuar voz com cancelamento de phase estéreo."
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
            isVocalReductionActive
              ? 'bg-rose-500/20 text-rose-500 dark:text-rose-400'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
          }`}
        >
          <Volume2 size={11} className={isVocalReductionActive ? 'animate-pulse' : ''} />
          <span className="hidden sm:inline">Atenuar</span>
        </button>

        <div className="w-px h-4 bg-border/40" />

        {activeTrack.instrumentalFile ? (
          <button
            type="button"
            onClick={() => toggleIaInstrumental(!isIaInstrumentalActive)}
            title="Alterna para o instrumental sem voz por IA."
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
              isIaInstrumentalActive
                ? 'bg-violet-500/20 text-violet-500 dark:text-violet-400'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
            }`}
          >
            <Sparkles size={11} className={isIaInstrumentalActive ? 'animate-pulse' : ''} />
            <span>{isIaInstrumentalActive ? 'Sem voz ✓' : 'Sem voz'}</span>
          </button>
        ) : isProcessingCloudSeparation ? (
          <div className="flex items-center gap-2 px-2.5 py-1.5 min-w-[160px]">
            <div className="w-2.5 h-2.5 border-2 border-sky-500 border-t-transparent rounded-full animate-spin shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[9px] font-bold text-sky-500 truncate">{cloudSeparationMessage}</p>
              <div className="w-full bg-sky-500/20 rounded-full h-0.5 mt-0.5">
                <div className="bg-sky-500 h-0.5 rounded-full transition-all" style={{ width: `${cloudSeparationProgress}%` }} />
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleStartCloudVocalSeparation}
            title="Remover a voz usando IA na nuvem (Demucs)."
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider text-sky-500 dark:text-sky-400 hover:bg-sky-500/10 transition-all cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
            <span>Remover voz</span>
          </button>
        )}
      </div>
    </div>
  );
};
