import type React from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import type { TranscriptionLine } from '../../types';
import { Button } from '../ui/button';

interface LyricsLineEditorProps {
  line: TranscriptionLine;
  idx: number;
  updateLineText: (idx: number, text: string) => void;
  updateLineTranslation: (idx: number, translation: string) => void;
  updateLineStartTimeDirectly: (idx: number, val: string) => void;
  handlePlayFromTime: (time: number) => void;
  adjustLineTime: (idx: number, delta: number) => void;
  insertLineAfter: (idx: number) => void;
  deleteLine: (idx: number) => void;
}

/** Edição de uma linha da letra: tempos, texto e tradução. */
export const LyricsLineEditor: React.FC<LyricsLineEditorProps> = ({
  line,
  idx,
  updateLineText,
  updateLineTranslation,
  updateLineStartTimeDirectly,
  handlePlayFromTime,
  adjustLineTime,
  insertLineAfter,
  deleteLine,
}) => {
  return (
    <div className="bg-card/60 border border-border/40 rounded-xl p-3.5 space-y-3 relative hover:border-border/80 transition-all">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-black text-muted-foreground/60 bg-muted/50 w-6 h-6 rounded-full flex items-center justify-center shrink-0">
          #{idx + 1}
        </span>

        {/* Inputs */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <span className="text-[9px] font-bold text-muted-foreground/60 uppercase tracking-wider block">Texto da Frase</span>
            <input
              type="text"
              value={line.text}
              onChange={(e) => updateLineText(idx, e.target.value)}
              className="w-full bg-muted/20 border border-border/30 rounded-lg px-2.5 py-1 text-xs font-semibold focus:border-primary focus:ring-1 focus:ring-primary/20 text-foreground"
            />
          </div>
          <div className="space-y-1">
            <span className="text-[9px] font-bold text-muted-foreground/60 uppercase tracking-wider block">Tradução</span>
            <input
              type="text"
              value={line.translation || ''}
              onChange={(e) => updateLineTranslation(idx, e.target.value)}
              placeholder="Tradução da frase..."
              className="w-full bg-muted/20 border border-border/30 rounded-lg px-2.5 py-1 text-xs font-medium focus:border-primary focus:ring-1 focus:ring-primary/20 text-foreground"
            />
          </div>
        </div>

        {/* Direto Tempo Input */}
        <div className="w-20 space-y-1 shrink-0">
          <span className="text-[9px] font-bold text-muted-foreground/60 uppercase tracking-wider block">Tempo (s)</span>
          <input
            type="number"
            step="0.1"
            min="0"
            value={line.startTime}
            onChange={(e) => updateLineStartTimeDirectly(idx, e.target.value)}
            className="w-full bg-muted/20 border border-border/30 rounded-lg px-2.5 py-1 text-xs font-bold font-mono focus:border-primary focus:ring-1 focus:ring-primary/20 text-foreground text-center"
          />
        </div>
      </div>

      {/* Ações da Linha */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-border/20">
        <div className="flex items-center gap-1.5">
          <Button
            onClick={() => handlePlayFromTime(line.startTime)}
            variant="ghost"
            size="sm"
            className="h-7 text-primary hover:bg-primary/10 text-[9px] font-extrabold rounded-md flex items-center gap-1 px-2.5 shrink-0"
            title="Ouvir áudio a partir deste ponto"
          >
            <Play size={10} className="fill-current" />
            Ouvir Trecho
          </Button>

          {/* Ajustadores Rápidos */}
          <span className="text-[9px] font-bold text-muted-foreground/40 uppercase select-none px-1">Ajuste rápido:</span>
          <button
            type="button"
            onClick={() => adjustLineTime(idx, -0.5)}
            className="h-6 px-1.5 bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground text-[9px] font-mono font-bold rounded border border-border/30 cursor-pointer animate-none"
            title="Voltar 0.5s"
          >
            -0.5s
          </button>
          <button
            type="button"
            onClick={() => adjustLineTime(idx, -0.1)}
            className="h-6 px-1.5 bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground text-[9px] font-mono font-bold rounded border border-border/30 cursor-pointer animate-none"
            title="Voltar 0.1s"
          >
            -0.1s
          </button>
          <button
            type="button"
            onClick={() => adjustLineTime(idx, 0.1)}
            className="h-6 px-1.5 bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground text-[9px] font-mono font-bold rounded border border-border/30 cursor-pointer animate-none"
            title="Avançar 0.1s"
          >
            +0.1s
          </button>
          <button
            type="button"
            onClick={() => adjustLineTime(idx, 0.5)}
            className="h-6 px-1.5 bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground text-[9px] font-mono font-bold rounded border border-border/30 cursor-pointer animate-none"
            title="Avançar 0.5s"
          >
            +0.5s
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            onClick={() => insertLineAfter(idx)}
            variant="ghost"
            size="sm"
            className="h-7 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 text-[9px] font-bold rounded-md flex items-center gap-1 px-2"
            title="Inserir nova frase abaixo"
          >
            <Plus size={10} />
            Inserir
          </Button>
          <Button
            onClick={() => deleteLine(idx)}
            variant="ghost"
            size="sm"
            className="h-7 text-rose-500 hover:bg-rose-500/10 text-[9px] font-bold rounded-md flex items-center gap-1 px-2"
            title="Excluir esta frase"
          >
            <Trash2 size={10} />
            Excluir
          </Button>
        </div>
      </div>
    </div>
  );
};
