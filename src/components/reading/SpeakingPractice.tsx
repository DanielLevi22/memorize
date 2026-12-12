import type React from 'react';
import { Mic, Volume2 } from 'lucide-react';
import type { DiffWord } from '../../utils/srs';
import { Button } from '../ui/button';
import type { TextLine } from '../../types';

interface SpeakingPracticeProps {
  isListeningSpeech: boolean;
  handleStartSpeechRecognition: (targetIndexOverride?: number | undefined) => void;
  speakSentenceOrSelection: (lineText: string) => void;
  line: TextLine;
  selectedWordIndices: Set<number>;
  setSelectedWordIndices: React.Dispatch<React.SetStateAction<Set<number>>>;
  setSpeechTargetSnippet: React.Dispatch<React.SetStateAction<string | null>>;
  speechSimilarity: number | null;
  speechTranscript: string;
  speechIsCorrect: boolean | null;
  speechTargetSnippet: string | null;
  speechWordDiffs: DiffWord[];
}

/** Modo Fala: grava a frase ativa e mostra o resultado. */
export const SpeakingPractice: React.FC<SpeakingPracticeProps> = ({
  isListeningSpeech,
  handleStartSpeechRecognition,
  speakSentenceOrSelection,
  line,
  selectedWordIndices,
  setSelectedWordIndices,
  setSpeechTargetSnippet,
  speechSimilarity,
  speechTranscript,
  speechIsCorrect,
  speechTargetSnippet,
  speechWordDiffs,
}) => {
  return (
    <div className="mt-3 pt-2.5 border-t border-border/40 flex flex-col gap-2.5 w-full animate-fadeIn" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          className={`h-8 px-3 rounded-lg border-2 flex items-center justify-center gap-1.5 cursor-pointer shadow-sm text-xs font-bold transition-all duration-200 ${
            isListeningSpeech
              ? 'bg-destructive/10 text-destructive border-destructive animate-pulse ring-4 ring-destructive/20'
              : 'bg-primary/10 border-primary text-primary hover:bg-primary/20'
          }`}
          onClick={() => handleStartSpeechRecognition()}
        >
          <Mic size={13} />
          {isListeningSpeech ? 'Ouvindo...' : 'Gravar Pronúncia'}
        </Button>

        <Button
          type="button"
          variant="outline"
          className="h-8 px-2.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
          onClick={() => speakSentenceOrSelection(line.original)}
          title="Ouvir pronúncia correta"
        >
          <Volume2 size={12} />
          Ouvir Frase
        </Button>

        {selectedWordIndices.size > 0 && (
          <Button
            type="button"
            variant="ghost"
            className="h-8 px-2.5 rounded-lg border border-dashed border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
            onClick={() => {
              setSelectedWordIndices(new Set());
              setSpeechTargetSnippet(null);
            }}
            title="Limpar seleção e praticar frase inteira"
          >
            Limpar Seleção
          </Button>
        )}

        {line.mastered && (
          <span className="text-[10px] bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
            ✓ Pronunciado
          </span>
        )}
      </div>

      {/* Speech feedback box */}
      {speechSimilarity !== null && (
        <div className="w-full max-w-xl p-2 rounded-xl border text-left text-xs space-y-1 bg-muted/40 border-border animate-in fade-in slide-in-from-top-1" title={speechTranscript}>
          {speechIsCorrect ? (
            <span className="font-bold text-emerald-600 dark:text-emerald-400 block text-[11px]">
              {speechTargetSnippet ? '✨ Excelente Pronúncia do Trecho!' : '✨ Excelente Pronúncia!'} ({Math.round(speechSimilarity)}%)
            </span>
          ) : (
            <span className="font-bold text-red-500 block text-[11px]">
              ❌ Pronúncia incorreta ({Math.round(speechSimilarity)}%)
            </span>
          )}

          {speechTargetSnippet && (
            <div className="border-t border-border/20 pt-1">
              <span className="text-[9px] text-zinc-400 block mb-0.5">Trecho Esperado:</span>
              <span className="font-bold text-foreground text-[11px] bg-primary/10 px-1.5 py-0.5 rounded font-mono inline-block mb-1">
                "{speechTargetSnippet}"
              </span>
            </div>
          )}
          
          <div className="border-t border-border/20 pt-1">
            <span className="text-[9px] text-zinc-400 block mb-0.5">Você Falou:</span>
            <div className="font-bold text-[12px] tracking-wide flex flex-wrap gap-x-1 gap-y-0.5 leading-normal font-mono">
              {speechWordDiffs.length === 0 ? (
                <span className="text-zinc-500 italic">Sem transcrição</span>
              ) : (
                speechWordDiffs.filter(t => t.type !== 'missing').map((token, idx) => (
                  <span 
                    key={idx} 
                    className={token.type === 'correct' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 line-through bg-red-500/10 px-0.5 rounded'}
                  >
                    {token.word}
                  </span>
                ))
              )}
            </div>
          </div>
          
          {speechIsCorrect && (
            <div className="text-[8.5px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-0.5 animate-pulse pt-0.5">
              {speechTargetSnippet ? '🚀 Trecho correto! Continue praticando ou limpe a seleção para avançar.' : '🚀 Pronúncia correta! Avançando para a próxima frase...'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
