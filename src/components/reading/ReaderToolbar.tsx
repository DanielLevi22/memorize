import type React from 'react';
import { BookOpen, Mic, Ear, Keyboard, Eye, EyeOff } from 'lucide-react';
import type { TextResource } from '../../types';

interface ReaderToolbarProps {
  readingPracticeMode: "none" | "speaking" | "writing";
  stopPlayback: () => void;
  setReadingPracticeMode: React.Dispatch<React.SetStateAction<"none" | "speaking" | "writing">>;
  activeLineIdx: number;
  setActiveLineIdx: React.Dispatch<React.SetStateAction<number>>;
  isListeningSpeech: boolean;
  openShadowing: () => void;
  shadowingLines: { text: string; translation: string; }[];
  selectedText: TextResource;
  speakText: (text: string) => void;
  setShowTranslation: React.Dispatch<React.SetStateAction<boolean>>;
  showTranslation: boolean;
  setHideActiveTranslation: React.Dispatch<React.SetStateAction<boolean>>;
  hideActiveTranslation: boolean;
}

/** Modos de prática, shadowing e tradução da aba Texto + Áudio. */
export const ReaderToolbar: React.FC<ReaderToolbarProps> = ({
  readingPracticeMode,
  stopPlayback,
  setReadingPracticeMode,
  activeLineIdx,
  setActiveLineIdx,
  isListeningSpeech,
  openShadowing,
  shadowingLines,
  selectedText,
  speakText,
  setShowTranslation,
  showTranslation,
  setHideActiveTranslation,
  hideActiveTranslation,
}) => {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
        {readingPracticeMode === 'speaking' ? 'Modo Treino de Pronúncia Ativo' : readingPracticeMode === 'writing' ? 'Modo Treino de Escrita Ativo' : 'Destaque Interativo (Clique para ouvir de onde quiser)'}
      </span>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 bg-muted p-1 rounded-xl border border-border/60">
          <button
            onClick={() => {
              stopPlayback();
              setReadingPracticeMode('none');
            }}
            className={`text-[10px] font-black px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
              readingPracticeMode === 'none'
                ? 'bg-card text-foreground shadow-sm shadow-black/5 dark:shadow-white/5 border border-border/40'
                : 'text-muted-foreground hover:text-foreground hover:bg-card/50 border border-transparent'
            }`}
          >
            <BookOpen size={11} />
            Leitura
          </button>
          <button
            onClick={() => {
              stopPlayback();
              setReadingPracticeMode('speaking');
              if (activeLineIdx < 0) setActiveLineIdx(0);
            }}
            className={`text-[10px] font-black px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
              readingPracticeMode === 'speaking'
                ? 'bg-card text-foreground shadow-sm shadow-black/5 dark:shadow-white/5 border border-border/40'
                : 'text-muted-foreground hover:text-foreground hover:bg-card/50 border border-transparent'
            }`}
          >
            <Mic size={11} className={isListeningSpeech ? 'animate-pulse text-destructive' : ''} />
            Modo Fala
          </button>
          <button
            onClick={openShadowing}
            disabled={shadowingLines.length === 0}
            title="Ouvir cada frase e repetir, em sequência"
            className="text-[10px] font-black px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 text-muted-foreground hover:text-foreground hover:bg-card/50 border border-transparent disabled:opacity-50"
          >
            <Ear size={11} />
            Shadowing
          </button>
          <button
            onClick={() => {
              stopPlayback();
              setReadingPracticeMode('writing');
              const startIdx = activeLineIdx >= 0 ? activeLineIdx : 0;
              if (activeLineIdx < 0) setActiveLineIdx(0);
              // Auto-speak the line
              setTimeout(() => {
                if (selectedText) {
                  speakText(selectedText.lines[startIdx].original);
                  const input = document.getElementById(`writing-input-${startIdx}`);
                  if (input) input.focus();
                }
              }, 100);
            }}
            className={`text-[10px] font-black px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
              readingPracticeMode === 'writing'
                ? 'bg-card text-foreground shadow-sm shadow-black/5 dark:shadow-white/5 border border-border/40'
                : 'text-muted-foreground hover:text-foreground hover:bg-card/50 border border-transparent'
            }`}
          >
            <Keyboard size={11} />
            Modo Escrita
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowTranslation(!showTranslation)}
            className={`text-[10px] font-black px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer flex items-center gap-1 shadow-sm ${
              showTranslation
                ? 'bg-primary text-primary-foreground border-primary'
                : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
            title={showTranslation ? 'Ocultar a tradução de todas as frases do texto' : 'Mostrar a tradução de todas as frases do texto'}
          >
            <Eye size={11} />
            <span>{showTranslation ? 'Tradução Geral: Visível' : 'Tradução Geral: Oculta'}</span>
          </button>

          <button
            onClick={() => setHideActiveTranslation(!hideActiveTranslation)}
            className={`text-[10px] font-black px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer flex items-center gap-1 shadow-sm ${
              hideActiveTranslation
                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500/20'
                : 'border-border bg-card text-zinc-500 hover:text-foreground hover:bg-muted'
            }`}
            title="Se ativado, a tradução da frase selecionada ficará oculta por padrão até que você clique nela"
          >
            {hideActiveTranslation ? <EyeOff size={11} /> : <Eye size={11} />}
            <span>{hideActiveTranslation ? 'Ocultar Frase Ativa: Sim' : 'Ocultar Frase Ativa: Não'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
