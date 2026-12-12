import type React from 'react';
import { Languages } from 'lucide-react';
import type { TranscriptionLine } from '../../types';
import { Button } from '../ui/button';

interface ReadingLyricsProps {
  lines: TranscriptionLine[];
  activeLineIdx: number;
  activeLineRef: React.RefObject<HTMLDivElement | null>;
  showTranslation: boolean;
  onPlayFrom: (startTime: number) => void;
  onTranslate: () => void;
}

/** Modo Leitura: a letra inteira legível, linha a linha com a tradução, acompanhando a música. */
export const ReadingLyrics: React.FC<ReadingLyricsProps> = ({
  lines,
  activeLineIdx,
  activeLineRef,
  showTranslation,
  onPlayFrom,
  onTranslate,
}) => {
  const missing = lines.filter(l => !l.translation).length;

  return (
    <div className="max-w-3xl mx-auto space-y-1.5 select-text">
      {showTranslation && missing > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/60 border border-border rounded-xl px-4 py-3 mb-3 text-xs font-semibold text-muted-foreground">
          <span>{missing} frase(s) sem tradução.</span>
          <Button type="button" size="sm" onClick={onTranslate} className="rounded-lg text-xs font-bold gap-1.5 cursor-pointer">
            <Languages size={13} /> Traduzir grátis
          </Button>
        </div>
      )}

      {lines.map((line, idx) => {
        const isActive = idx === activeLineIdx;
        return (
          <div
            key={line.id || idx}
            ref={isActive ? activeLineRef : null}
            aria-current={isActive || undefined}
            onClick={() => {
              // Selecionar um trecho para copiar não deve pular a música
              if (!window.getSelection()?.toString()) onPlayFrom(line.startTime);
            }}
            title="Tocar a partir desta frase"
            className={`flex items-start gap-4 px-4 py-3 rounded-xl border cursor-pointer transition-colors ${
              isActive ? 'bg-primary/5 border-primary/30' : 'border-transparent hover:bg-muted/50'
            }`}
          >
            <span className="w-6 shrink-0 pt-1 text-right text-[10px] font-bold tabular-nums text-muted-foreground select-none">
              {idx + 1}
            </span>
            <div className="min-w-0 space-y-1 wrap-anywhere">
              <p className={`text-base leading-relaxed text-foreground ${isActive ? 'font-extrabold' : 'font-semibold'}`}>{line.text}</p>
              {showTranslation && line.translation && (
                <p className="text-sm leading-relaxed text-muted-foreground">{line.translation}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
