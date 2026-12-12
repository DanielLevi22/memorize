import type React from 'react';
import { Settings2 } from 'lucide-react';
import type { TranscriptionLine } from '../../types';
import { Button } from '../ui/button';

interface LyricsSyncPanelProps {
  tempLines: TranscriptionLine[];
  syncingLineIdx: number;
  formatTime: (seconds: number) => string;
  handleNextSyncStamp: () => void;
  undoLastStamp: () => void;
  handleSaveTranscription: (linesOverride?: TranscriptionLine[] | undefined) => Promise<void>;
}

/** Sincronização manual da letra enquanto a música toca. */
export const LyricsSyncPanel: React.FC<LyricsSyncPanelProps> = ({
  tempLines,
  syncingLineIdx,
  formatTime,
  handleNextSyncStamp,
  undoLastStamp,
  handleSaveTranscription,
}) => {
  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4 animate-fadeIn">
      <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 text-[10px] text-amber-600 dark:text-amber-400 font-bold flex items-center justify-between shrink-0">
        <span className="flex items-center gap-1.5">
          <Settings2 size={11} /> Sincronia Manual Ativa
        </span>
        <span>
          Atalhos: <kbd className="bg-card px-1 rounded border border-border/30 font-mono text-[9px]">ESPAÇO / ENTER</kbd> Carimbar • <kbd className="bg-card px-1 rounded border border-border/30 font-mono text-[9px]">BACKSPACE</kbd> Desfazer
        </span>
      </div>

      {/* Lista de Letras para Carimbagem */}
      <div className="flex-1 overflow-y-auto no-scrollbar pr-1 border border-border/40 rounded-2xl bg-muted/10 p-3 space-y-1.5 min-h-[180px]">
        {tempLines.map((line, idx) => {
          const isCurrent = syncingLineIdx === idx;
          const isStamped = idx < syncingLineIdx;
          
          return (
            <div
              key={line.id || idx}
              className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-all duration-200 ${
                isCurrent
                  ? 'bg-primary/10 border-primary/40 text-foreground font-extrabold ring-1 ring-primary/20 scale-[1.01]'
                  : isStamped
                  ? 'bg-emerald-500/[0.03] border-emerald-500/15 text-muted-foreground/80 font-medium'
                  : 'bg-transparent border-transparent text-muted-foreground/40'
              }`}
            >
              <div className="flex items-center gap-3 truncate">
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold ${
                  isCurrent
                    ? 'bg-primary text-primary-foreground'
                    : isStamped
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'bg-muted text-muted-foreground'
                }`}>
                  {idx + 1}
                </span>
                <span className="truncate">{line.text}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0 font-mono text-[9px] font-black">
                {isStamped ? (
                  <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-md">
                    {formatTime(line.startTime)}
                  </span>
                ) : isCurrent ? (
                  <span className="text-primary bg-primary/10 px-1.5 py-0.5 rounded-md animate-pulse">
                    Aguardando
                  </span>
                ) : (
                  <span className="text-muted-foreground/30">
                    --:--
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Painel de Controles Manuais */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 pt-2 border-t border-border/20">
        <Button
          onClick={handleNextSyncStamp}
          disabled={syncingLineIdx >= tempLines.length}
          className="col-span-2 bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs h-11 rounded-xl shadow-lg shadow-primary/10 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          Carimbar Linha ({syncingLineIdx + 1}/{tempLines.length})
        </Button>

        <Button
          onClick={undoLastStamp}
          disabled={syncingLineIdx === 0}
          variant="outline"
          className="border-border/60 hover:bg-muted text-foreground font-bold text-xs h-11 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          Desfazer Marco
        </Button>

        <Button
          onClick={() => handleSaveTranscription()}
          disabled={syncingLineIdx === 0}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs h-11 rounded-xl shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          Salvar Sincronia
        </Button>
      </div>
    </div>
  );
};
