import type React from 'react';
import { Mic } from 'lucide-react';
import type { TranscriptionLine } from '../../types';
import type { DiffWord } from '../../utils/srs';
import { SaveErrorsButton } from '../SaveErrorsButton';

interface PronunciationPanelProps {
  startSpeechRecognition: () => void;
  isListeningSpeech: boolean;
  activeLineIdx: number;
  displayedLines: { id: any; text: any; translation: any; startTime: any; endTime: any; difficulty: any; words: any; }[] | TranscriptionLine[];
  micCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  speechWordDiffs: DiffWord[];
  speechTranscript: string;
  displayedSimilarity: number | null;
  lineScores: Record<number, number>;
  missedWordItems: { front: string; context: string; }[];
}

/** Desafio de Pronúncia: microfone, onda e nota da frase. */
export const PronunciationPanel: React.FC<PronunciationPanelProps> = ({
  startSpeechRecognition,
  isListeningSpeech,
  activeLineIdx,
  displayedLines,
  micCanvasRef,
  speechWordDiffs,
  speechTranscript,
  displayedSimilarity,
  lineScores,
  missedWordItems,
}) => {
  return (
    <div className="mx-6 mb-3 p-4 bg-card border border-border/80 rounded-2xl shadow-xl space-y-3 animate-fadeIn relative overflow-hidden shrink-0 select-none">
      <div className="absolute inset-0 bg-primary/[0.02] pointer-events-none" />
      
      <div className="flex items-center justify-between gap-3 relative z-10 border-b border-border/30 pb-2">
        <div className="flex items-center gap-2">
          <span className="flex h-2.5 w-2.5 rounded-full bg-primary animate-ping" />
          <span className="text-[10px] font-black text-foreground uppercase tracking-widest">
            Reconhecimento de Voz
          </span>
        </div>

        <button
          onClick={startSpeechRecognition}
          className={`h-8 px-3.5 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95 border ${
            isListeningSpeech
              ? 'bg-rose-500/10 border-rose-500/25 text-rose-500 hover:bg-rose-500/20 shadow-sm shadow-rose-500/5'
              : 'bg-primary text-primary-foreground shadow-primary/20 hover:bg-primary/90'
          }`}
          title={isListeningSpeech ? 'Desativar Microfone' : 'Ativar Microfone'}
        >
          <Mic size={12} className={isListeningSpeech ? 'animate-pulse' : ''} />
          <span>{isListeningSpeech ? 'Parar Microfone' : 'Ativar Microfone'}</span>
        </button>
      </div>

      {activeLineIdx >= 0 && displayedLines[activeLineIdx] ? (
        <div className="space-y-3 relative z-10">
          {/* Reactive Waveform Visualizer */}
          {isListeningSpeech && (
            <div className="relative w-full h-14 rounded-xl bg-muted/10 border border-border/25 overflow-hidden flex items-center justify-center animate-fadeIn shadow-inner">
              <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 via-violet-500/10 to-pink-500/5 blur-xl opacity-70 pointer-events-none" />
              <canvas ref={micCanvasRef} className="w-full h-full block relative z-10" />
            </div>
          )}

          {/* Word feedback list */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 px-4 py-2 border border-border/30 rounded-xl bg-muted/20 min-h-[42px]">
            {speechWordDiffs.length > 0 ? (
              speechWordDiffs.map((word, wIdx) => {
                let colorClass = 'text-muted-foreground/60 border-transparent';
                let bgClass = 'bg-transparent';
                
                if (word.type === 'correct') {
                  colorClass = 'text-emerald-500 dark:text-emerald-400 font-bold';
                  bgClass = 'bg-emerald-500/15 border-emerald-500/30 dark:border-emerald-500/20 backdrop-blur-md shadow-[0_0_12px_rgba(16,185,129,0.12)]';
                } else if (word.type === 'incorrect') {
                  colorClass = 'text-rose-500 dark:text-rose-400 font-bold';
                  bgClass = 'bg-rose-500/15 border-rose-500/30 dark:border-rose-500/20 backdrop-blur-md shadow-[0_0_12px_rgba(244,63,94,0.12)]';
                } else if (word.type === 'missing') {
                  colorClass = 'text-rose-500/70 dark:text-rose-400/70 font-semibold';
                  bgClass = 'bg-rose-500/5 border-rose-500/10 backdrop-blur-sm';
                }
                
                return (
                  <span
                    key={wIdx}
                    className={`px-2.5 py-1 rounded-lg border text-xs leading-none transition-all animate-badge-pop-in ${colorClass} ${bgClass}`}
                  >
                    {word.word}
                  </span>
                );
              })
            ) : (
              <span className="text-[10px] font-extrabold text-muted-foreground/50 italic">
                {isListeningSpeech ? 'Cante ou fale a frase ativa agora...' : 'Microfone desativado.'}
              </span>
            )}
          </div>

          {speechTranscript && (
            <p className="text-[10px] font-semibold text-muted-foreground leading-normal text-center">
              Você falou: <span className="text-foreground font-extrabold">"{speechTranscript}"</span>
            </p>
          )}

          <div className="flex items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-1.5">
              {displayedSimilarity !== null && (
                <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-lg text-white shadow-md transition-all duration-300 ${
                  displayedSimilarity >= 80
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 shadow-emerald-500/25 border border-emerald-500/20'
                    : displayedSimilarity >= 50
                    ? 'bg-gradient-to-r from-amber-500 to-orange-600 shadow-amber-500/25 border border-amber-500/20'
                    : 'bg-gradient-to-r from-rose-500 to-pink-600 shadow-rose-500/25 border border-rose-500/20'
                }`}>
                  Precisão: {displayedSimilarity}%
                </span>
              )}
            </div>

            {Object.keys(lineScores).length > 0 && (
              <span className="text-[9px] font-black uppercase text-primary bg-primary/10 border border-primary/20 px-2.5 py-0.5 rounded-md">
                Média do Álbum: {Math.round(
                  Object.values(lineScores).reduce((a, b) => a + b, 0) / Object.keys(lineScores).length
                )}%
              </span>
            )}
          </div>
        </div>
      ) : (
        <p className="text-[10px] font-bold text-muted-foreground/60 text-center py-2 italic leading-normal">
          Dê play na música para iniciar a verificação da pronúncia.
        </p>
      )}

      {missedWordItems.length > 0 && (
        <SaveErrorsButton
          source="karaoke"
          label={`Salvar ${missedWordItems.length} palavra(s) para revisar`}
          items={missedWordItems}
          className="relative z-10"
        />
      )}
    </div>
  );
};
