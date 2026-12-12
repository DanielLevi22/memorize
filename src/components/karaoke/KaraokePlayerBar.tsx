import type React from 'react';
import { Music, Repeat } from 'lucide-react';
import type { AudioTrack, TranscriptionLine } from '../../types';

interface KaraokePlayerBarProps {
  duration: number;
  progress: number;
  handleScrub: (value: number) => void;
  activeTrack: AudioTrack;
  playlistCoverUrls: Record<string, string>;
  activeLineIdx: number;
  displayedLines: { id: any; text: any; translation: any; startTime: any; endTime: any; difficulty: any; words: any; }[] | TranscriptionLine[];
  showTranslation: boolean;
  formatTime: (seconds: number) => string;
  toggleVocalReduction: (active: boolean) => void;
  isVocalReductionActive: boolean;
  toggleIaInstrumental: (active: boolean) => void;
  isIaInstrumentalActive: boolean;
  setIsLooping: React.Dispatch<React.SetStateAction<boolean>>;
  isLooping: boolean;
  playbackSpeed: number;
  handleSpeedChange: (speed: number) => void;
  handlePrevTrack: () => void;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  isPlaying: boolean;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  handleNextTrack: () => void;
}

/** Barra fixa de reprodução no rodapé. */
export const KaraokePlayerBar: React.FC<KaraokePlayerBarProps> = ({
  duration,
  progress,
  handleScrub,
  activeTrack,
  playlistCoverUrls,
  activeLineIdx,
  displayedLines,
  showTranslation,
  formatTime,
  toggleVocalReduction,
  isVocalReductionActive,
  toggleIaInstrumental,
  isIaInstrumentalActive,
  setIsLooping,
  isLooping,
  playbackSpeed,
  handleSpeedChange,
  handlePrevTrack,
  audioRef,
  isPlaying,
  setIsPlaying,
  handleNextTrack,
}) => {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none">
      <div className="w-full pointer-events-auto bg-card/65 backdrop-blur-2xl border-t border-border/40 shadow-2xl shadow-black/30 overflow-hidden flex flex-col animate-fadeIn">
        {/* Interactive Progress Bar */}
        <div className="relative h-1 w-full bg-border/20 group/progress">
          <div
            className="absolute h-full bg-primary"
            style={{ width: duration ? `${Math.min((progress / duration) * 100, 100)}%` : '0%' }}
          />
          <input
            type="range"
            min="0"
            max={duration || 100}
            value={progress}
            step={0.1}
            onChange={(e) => handleScrub(parseFloat(e.target.value))}
            disabled={!activeTrack}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-10"
          />
        </div>

        <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-8">
          {/* Left Side: Track details */}
          <div className="flex-1 min-w-0 flex items-center gap-3">
            {(() => {
              const coverSrc = playlistCoverUrls[activeTrack.playlistId];
              return coverSrc ? (
                <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-border/40 shadow-sm hidden sm:block">
                  <img src={coverSrc} alt={activeTrack.title} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-lg shrink-0 bg-muted/60 border border-border/30 flex items-center justify-center text-muted-foreground hidden sm:flex">
                  <Music size={16} />
                </div>
              );
            })()}

            <div className="flex-1 min-w-0">
              {activeLineIdx >= 0 && displayedLines[activeLineIdx] ? (
                <p className="text-xs sm:text-sm font-extrabold text-primary truncate animate-fadeIn">
                  {displayedLines[activeLineIdx].text}
                </p>
              ) : (
                <p className="text-xs font-bold text-foreground truncate">
                  {activeTrack.title}
                </p>
              )}
              {activeLineIdx >= 0 && displayedLines[activeLineIdx]?.translation && showTranslation && (
                <p className="text-[10px] text-muted-foreground truncate font-medium mt-0.5 animate-fadeIn">
                  {displayedLines[activeLineIdx].translation}
                </p>
              )}
            </div>
          </div>

          {/* Right Side: Player controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <p className="text-[10px] text-muted-foreground font-mono tabular-nums hidden md:block">
              {formatTime(progress)} / {formatTime(duration)}
            </p>

            <div className="flex items-center bg-muted/40 border border-border/30 rounded-xl p-0.5 gap-0.5 hidden sm:flex">
              <button
                type="button"
                onClick={() => toggleVocalReduction(!isVocalReductionActive)}
                title="Atenuar voz (DSP)"
                className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                  isVocalReductionActive
                    ? 'bg-rose-500/20 text-rose-500 dark:text-rose-400'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                DSP
              </button>

              <div className="w-px h-3 bg-border/40" />

              {activeTrack.instrumentalFile ? (
                <button
                  type="button"
                  onClick={() => toggleIaInstrumental(!isIaInstrumentalActive)}
                  title="Alternar instrumental sem voz (IA)"
                  className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    isIaInstrumentalActive
                      ? 'bg-violet-500/20 text-violet-500 dark:text-violet-400'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  IA
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Instrumental IA indisivivel para esta faixa"
                  className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider text-muted-foreground/30 cursor-not-allowed"
                >
                  IA
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsLooping(!isLooping)}
              className={`text-[9px] sm:text-[10px] font-black rounded-xl px-2.5 py-1.5 transition-all cursor-pointer shrink-0 flex items-center gap-1 ${
                isLooping 
                  ? 'bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-400 font-bold' 
                  : 'text-muted-foreground hover:text-foreground bg-muted hover:bg-muted/80'
              }`}
              title={isLooping ? 'Desativar repetição da faixa' : 'Repetir faixa continuamente'}
            >
              <Repeat size={10} className={isLooping ? 'animate-spin-slow' : ''} />
              <span className="hidden xs:inline">Loop</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const speeds = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
                const next = speeds[(speeds.indexOf(playbackSpeed) + 1) % speeds.length];
                handleSpeedChange(next);
              }}
              className="text-[9px] sm:text-[10px] font-black text-muted-foreground hover:text-foreground bg-muted hover:bg-muted/80 rounded-xl px-2.5 py-1.5 transition-all cursor-pointer tabular-nums shrink-0"
              title="Velocidade de reprodução"
            >
              {playbackSpeed}×
            </button>

            <button
              type="button"
              onClick={handlePrevTrack}
              className="w-8 h-8 rounded-full text-muted-foreground hover:text-foreground flex items-center justify-center transition-all cursor-pointer hover:bg-muted shrink-0"
              title="Faixa Anterior"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="19 20 9 12 19 4 19 20"/>
                <line x1="5" y1="19" x2="5" y2="5"/>
              </svg>
            </button>

            <button
              type="button"
              onClick={() => {
                if (audioRef.current) {
                  if (isPlaying) {
                    audioRef.current.pause();
                    setIsPlaying(false);
                  } else {
                    audioRef.current.play().catch(e => console.warn(e));
                    setIsPlaying(true);
                  }
                }
              }}
              className="w-9 h-9 sm:w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/95 active:scale-95 transition-all cursor-pointer shadow-lg shadow-primary/25 shrink-0"
              title={isPlaying ? 'Pausar' : 'Reproduzir'}
            >
              {isPlaying ? (
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" className="sm:w-4 sm:h-4" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1"/>
                  <rect x="14" y="4" width="4" height="16" rx="1"/>
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" className="sm:w-4 sm:h-4" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5,3 19,12 5,21"/>
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={handleNextTrack}
              className="w-8 h-8 rounded-full text-muted-foreground hover:text-foreground flex items-center justify-center transition-all cursor-pointer hover:bg-muted shrink-0"
              title="Proxima Faixa"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="5 4 15 12 5 20 5 4"/>
                <line x1="19" y1="5" x2="19" y2="19"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
