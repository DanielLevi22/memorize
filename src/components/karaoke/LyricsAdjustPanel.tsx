import type React from 'react';
import { Plus, Save } from 'lucide-react';
import type { TranscriptionLine } from '../../types';
import { Button } from '../ui/button';
import { LyricsLineEditor } from './LyricsLineEditor';

interface LyricsAdjustPanelProps {
  insertLineAtStart: () => void;
  tempLines: TranscriptionLine[];
  updateLineText: (idx: number, text: string) => void;
  updateLineTranslation: (idx: number, translation: string) => void;
  updateLineStartTimeDirectly: (idx: number, val: string) => void;
  handlePlayFromTime: (time: number) => void;
  adjustLineTime: (idx: number, delta: number) => void;
  insertLineAfter: (idx: number) => void;
  deleteLine: (idx: number) => void;
  insertLineAtEnd: () => void;
  handleSaveTranscription: (linesOverride?: TranscriptionLine[] | undefined) => Promise<void>;
}

/** Ajuste fino de tempos, textos e traduções. */
export const LyricsAdjustPanel: React.FC<LyricsAdjustPanelProps> = ({
  insertLineAtStart,
  tempLines,
  updateLineText,
  updateLineTranslation,
  updateLineStartTimeDirectly,
  handlePlayFromTime,
  adjustLineTime,
  insertLineAfter,
  deleteLine,
  insertLineAtEnd,
  handleSaveTranscription,
}) => {
  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4 animate-fadeIn">
      <div className="flex-1 overflow-y-auto no-scrollbar pr-1 border border-border/40 rounded-2xl bg-muted/10 p-4 space-y-3 min-h-[300px]">
        <div className="flex items-center justify-between pb-2 border-b border-border/20">
          <h4 className="text-[10px] font-black text-foreground uppercase tracking-widest flex items-center gap-1.5">
            Ajuste Fino de Tempos e Frases
          </h4>
          <Button
            onClick={insertLineAtStart}
            variant="outline"
            size="sm"
            className="h-8 border-border/60 hover:bg-muted text-foreground font-bold text-[10px] rounded-lg flex items-center gap-1 cursor-pointer"
          >
            <Plus size={12} />
            Inserir no Início
          </Button>
        </div>

        {tempLines.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-12 px-4 space-y-3.5 border-2 border-dashed border-border/40 rounded-xl bg-card/25 my-4">
            <div className="p-3 bg-muted/40 rounded-full text-muted-foreground/60 border border-border/20 shadow-inner">
              <Plus size={24} />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-foreground">Sem frases configuradas</p>
              <p className="text-[10px] text-muted-foreground max-w-xs leading-normal">
                Insira frases individualmente com tempo abaixo, ou volte na aba <strong>Letra Texto</strong> para colar toda a letra de uma vez.
              </p>
            </div>
            <Button
              onClick={insertLineAtStart}
              size="sm"
              className="bg-primary hover:bg-primary/95 text-primary-foreground font-extrabold text-[10px] h-8 px-4 rounded-lg cursor-pointer flex items-center gap-1.5"
            >
              <Plus size={12} />
              Adicionar Primeira Frase
            </Button>
          </div>
        ) : (
          <>
            {tempLines.map((line, idx) => (
              <LyricsLineEditor
                key={line.id || idx}
                line={line}
                idx={idx}
                updateLineText={updateLineText}
                updateLineTranslation={updateLineTranslation}
                updateLineStartTimeDirectly={updateLineStartTimeDirectly}
                handlePlayFromTime={handlePlayFromTime}
                adjustLineTime={adjustLineTime}
                insertLineAfter={insertLineAfter}
                deleteLine={deleteLine}
              />
            ))}

            <div className="flex justify-center pt-2">
              <Button
                onClick={insertLineAtEnd}
                variant="outline"
                className="w-full max-w-xs border-dashed border-border/60 hover:bg-muted text-muted-foreground hover:text-foreground font-bold text-[10px] h-9 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus size={12} />
                Adicionar Nova Frase no Final
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Salvar Botão no Ajuste */}
      <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/20 shrink-0">
        <span className="text-[10px] text-muted-foreground font-bold leading-normal">
          Dica: Ordene e ajuste os tempos de cada linha. Ao finalizar, salve as alterações.
        </span>
        <Button
          onClick={() => handleSaveTranscription()}
          disabled={tempLines.length === 0}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs h-11 rounded-xl shadow-lg flex items-center justify-center gap-1.5 cursor-pointer px-6"
        >
          <Save size={13} />
          Salvar Sincronia e Frases
        </Button>
      </div>
    </div>
  );
};
