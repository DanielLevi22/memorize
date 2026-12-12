import type React from 'react';
import { Volume2 } from 'lucide-react';
import type { DiffChar } from '../../utils/srs';
import { Button } from '../ui/button';
import type { TextLine } from '../../types';

interface WritingPracticeProps {
  speakText: (text: string) => void;
  line: TextLine;
  index: number;
  writingInput: string;
  setWritingInput: React.Dispatch<React.SetStateAction<string>>;
  handleCheckWritingPracticeAnswer: () => void;
  isActiveLine: boolean;
  writingIsCorrect: boolean | null;
  handleRevealWritingAnswer: () => void;
  handleNextWritingSentence: () => void;
  writingCharDiffs: DiffChar[];
}

/** Modo Escrita: digitar a frase ativa e conferir. */
export const WritingPractice: React.FC<WritingPracticeProps> = ({
  speakText,
  line,
  index,
  writingInput,
  setWritingInput,
  handleCheckWritingPracticeAnswer,
  isActiveLine,
  writingIsCorrect,
  handleRevealWritingAnswer,
  handleNextWritingSentence,
  writingCharDiffs,
}) => {
  return (
    <div className="mt-3 pt-2.5 border-t border-border/40 flex flex-col gap-2.5 w-full animate-fadeIn" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-8 px-2.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
          onClick={() => speakText(line.original)}
          title="Ouvir áudio da frase"
        >
          <Volume2 size={12} />
          Ouvir Frase
        </Button>

        {line.mastered && (
          <span className="text-[10px] bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
            ✓ Masterizado
          </span>
        )}
      </div>

      {/* Input typing field */}
      <div className="flex items-center gap-2 w-full max-w-xl">
        <input
          id={`writing-input-${index}`}
          type="text"
          value={writingInput}
          onChange={(e) => setWritingInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleCheckWritingPracticeAnswer();
            }
          }}
          placeholder="Digite a frase em inglês..."
          className="flex-1 h-9 px-3 text-xs bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-foreground placeholder:text-muted-foreground"
          autoFocus={isActiveLine}
          disabled={writingIsCorrect === true}
        />
        <Button
          type="button"
          className="h-9 px-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold cursor-pointer"
          onClick={handleCheckWritingPracticeAnswer}
          disabled={writingIsCorrect === true}
        >
          Verificar
        </Button>
        {writingIsCorrect !== true && (
          <Button
            type="button"
            variant="ghost"
            className="h-9 px-2.5 rounded-xl border border-border hover:bg-muted text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
            onClick={handleRevealWritingAnswer}
          >
            Revelar
          </Button>
        )}
        {writingIsCorrect !== null && (
          <Button
            type="button"
            variant="ghost"
            className="h-9 px-2.5 rounded-xl border border-border hover:bg-muted text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
            onClick={handleNextWritingSentence}
          >
            Pular
          </Button>
        )}
      </div>

      {/* Writing feedback box */}
      {writingIsCorrect !== null && (
        <div className="w-full max-w-xl p-3 rounded-xl border text-left text-xs space-y-2 bg-muted/40 border-border animate-in fade-in slide-in-from-top-1">
          {writingIsCorrect ? (
            <span className="font-bold text-emerald-600 dark:text-emerald-400 block text-[11px]">
              ✨ Excelente Escrita!
            </span>
          ) : (
            <span className="font-bold text-red-500 block text-[11px]">
              ❌ Resposta incorreta - compare abaixo:
            </span>
          )}

          {/* Compare side-by-side or stacked layout */}
          <div className="space-y-1.5">
            <div>
              <span className="text-[9px] text-zinc-400 block mb-0.5">Esperado (Correto):</span>
              <div className="font-bold text-[12px] tracking-wide leading-normal font-mono text-foreground">
                {line.original}
              </div>
            </div>
            
            <div className="border-t border-border/20 pt-1.5">
              <span className="text-[9px] text-zinc-400 block mb-0.5">Você Digitou:</span>
              <div className="font-bold text-[12px] tracking-wide flex flex-wrap gap-x-0.5 gap-y-0.5 leading-normal font-mono whitespace-pre-wrap">
                {writingCharDiffs.length === 0 ? (
                  <span className="text-zinc-500 italic">Vazio</span>
                ) : (
                  writingCharDiffs.map((token, idx) => {
                    if (token.type === 'correct') {
                      return (
                        <span key={idx} className="text-emerald-600 dark:text-emerald-400">
                          {token.char}
                        </span>
                      );
                    } else if (token.type === 'incorrect') {
                      return (
                        <span key={idx} className="text-red-500 line-through bg-red-500/10 px-0.5 rounded">
                          {token.char}
                        </span>
                      );
                    } else {
                      // missing
                      return (
                        <span key={idx} className="text-amber-500 bg-amber-500/10 px-0.5 rounded font-black">
                          {token.char}
                        </span>
                      );
                    }
                  })
                )}
              </div>
            </div>
          </div>

          {writingIsCorrect && (
            <div className="text-[8.5px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-0.5 animate-pulse pt-0.5">
              🚀 Resposta correta! Avançando para a próxima frase...
            </div>
          )}
        </div>
      )}
    </div>
  );
};
