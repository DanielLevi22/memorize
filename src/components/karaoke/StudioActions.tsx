import type React from 'react';
import { Repeat, Mic, Languages, Settings2, Trash2, Minimize2, Maximize2 } from 'lucide-react';
import type { TranscriptionLine, TextResource } from '../../types';

interface StudioActionsProps {
  setIsLoopingLine: React.Dispatch<React.SetStateAction<boolean>>;
  isLoopingLine: boolean;
  setIsDictationMode: React.Dispatch<React.SetStateAction<boolean>>;
  isDictationMode: boolean;
  handleToggleReadingVisibility: () => Promise<void>;
  activeReadingText: TextResource | null | undefined;
  setShowTranslation: React.Dispatch<React.SetStateAction<boolean>>;
  showTranslation: boolean;
  isEditingLyrics: boolean;
  setIsEditingLyrics: React.Dispatch<React.SetStateAction<boolean>>;
  setTranscriptionText: React.Dispatch<React.SetStateAction<string>>;
  displayedLines: { id: any; text: any; translation: any; startTime: any; endTime: any; difficulty: any; words: any; }[] | TranscriptionLine[];
  setTempLines: React.Dispatch<React.SetStateAction<TranscriptionLine[]>>;
  setSyncingLineIdx: React.Dispatch<React.SetStateAction<number>>;
  setTranscriptionTab: React.Dispatch<React.SetStateAction<"view" | "sync" | "adjust">>;
  hasAnyTranscription: boolean;
  setIsConfirmDeleteLyricsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsFullscreenMode: (fs: boolean) => void;
  isFullscreenMode: boolean;
}

/** Ações do estúdio: repetição, ditado, tela cheia e letra. */
export const StudioActions: React.FC<StudioActionsProps> = ({
  setIsLoopingLine,
  isLoopingLine,
  setIsDictationMode,
  isDictationMode,
  handleToggleReadingVisibility,
  activeReadingText,
  setShowTranslation,
  showTranslation,
  isEditingLyrics,
  setIsEditingLyrics,
  setTranscriptionText,
  displayedLines,
  setTempLines,
  setSyncingLineIdx,
  setTranscriptionTab,
  hasAnyTranscription,
  setIsConfirmDeleteLyricsModalOpen,
  setIsFullscreenMode,
  isFullscreenMode,
}) => {
  return (
    <div className="flex items-center gap-2">
      {/* Loop de Frase */}
      <button
        onClick={() => setIsLoopingLine(!isLoopingLine)}
        className={`p-1.5 rounded-xl border transition-colors cursor-pointer shadow-sm text-xs font-bold flex items-center gap-1.5 ${
          isLoopingLine
            ? 'bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-400 shadow-sm shadow-amber-500/10'
            : 'border-border/50 bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
        }`}
        title={isLoopingLine ? 'Desativar loop da frase atual' : 'Ativar loop da frase atual'}
      >
        <Repeat size={14} className={isLoopingLine ? 'animate-pulse' : ''} />
        <span className="hidden sm:inline text-[10px]">Loop Frase</span>
      </button>

      {/* Modo Ditado */}
      <button
        onClick={() => setIsDictationMode(!isDictationMode)}
        className={`p-1.5 rounded-xl border transition-colors cursor-pointer shadow-sm text-xs font-bold flex items-center gap-1.5 ${
          isDictationMode
            ? 'bg-sky-500/15 border-sky-500/35 text-sky-600 dark:text-sky-400 shadow-sm shadow-sky-500/10'
            : 'border-border/50 bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
        }`}
        title={isDictationMode ? 'Desativar Modo Ditado (Auto-pause)' : 'Ativar Modo Ditado (Pausar áudio ao final de cada frase)'}
      >
        <Mic size={14} className={isDictationMode ? 'animate-pulse' : ''} />
        <span className="hidden sm:inline text-[10px]">Modo Ditado</span>
      </button>

      {/* Importar para Leituras */}
      <button
        type="button"
        onClick={handleToggleReadingVisibility}
        className={`p-1.5 rounded-xl border transition-colors cursor-pointer shadow-sm text-xs font-bold flex items-center gap-1.5 ${
          activeReadingText?.showInReadings
            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-400 shadow-sm shadow-emerald-500/10'
            : 'border-border/50 bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
        }`}
        title={activeReadingText?.showInReadings ? "Configurar Pasta de Importação" : "Importar música para o menu de Leitura"}
      >
        <span>📖</span>
        <span className="hidden sm:inline text-[10px]">
          {activeReadingText?.showInReadings ? 'Importado' : 'Importar'}
        </span>
      </button>

      {/* Alternar tradução */}
      <button
        onClick={() => setShowTranslation(!showTranslation)}
        className={`p-1.5 rounded-xl border transition-colors cursor-pointer shadow-sm ${
          showTranslation
            ? 'bg-primary/10 border-primary/20 text-primary hover:bg-primary/20'
            : 'border-border/50 bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
        }`}
        title={showTranslation ? 'Ocultar traduções' : 'Mostrar traduções'}
      >
        <Languages size={14} />
      </button>

      {/* Editar Letras */}
      <button
        type="button"
        onClick={() => {
          if (isEditingLyrics) {
            setIsEditingLyrics(false);
          } else {
            setTranscriptionText(displayedLines.map((l: any) => l.text).join('\n'));
            setTempLines(displayedLines);
            setSyncingLineIdx(0);
            setTranscriptionTab('view');
            setIsEditingLyrics(true);
          }
        }}
        className={`p-1.5 rounded-xl border transition-colors cursor-pointer shadow-sm text-xs font-bold flex items-center gap-1.5 ${
          isEditingLyrics
            ? 'bg-primary/15 border-primary/35 text-primary hover:bg-primary/20 shadow-sm shadow-primary/10'
            : 'border-border/50 bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
        }`}
        title={isEditingLyrics ? "Sair da Edição" : "Editar Letras"}
      >
        <Settings2 size={14} />
        <span className="hidden sm:inline text-[10px]">Editar Letra</span>
      </button>

      {/* Excluir Transcrição — mantém a música, descarta letra/tradução/tempos */}
      {hasAnyTranscription && (
        <button
          type="button"
          onClick={() => setIsConfirmDeleteLyricsModalOpen(true)}
          className="p-1.5 rounded-xl border border-border/50 bg-card text-muted-foreground hover:text-destructive hover:bg-destructive/10 hover:border-destructive/35 transition-colors cursor-pointer shadow-sm text-xs font-bold flex items-center gap-1.5"
          title="Excluir a transcrição desta música (a faixa de áudio é mantida)"
        >
          <Trash2 size={14} />
          <span className="hidden sm:inline text-[10px]">Excluir Letra</span>
        </button>
      )}

      {/* Alternar Tela Cheia */}
      <button
        onClick={() => setIsFullscreenMode(!isFullscreenMode)}
        className={`p-1.5 rounded-xl border transition-colors cursor-pointer shadow-sm ${
          isFullscreenMode
            ? 'bg-primary/15 border-primary/35 text-primary hover:bg-primary/20 shadow-sm shadow-primary/10'
            : 'border-border/50 bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
        }`}
        title={isFullscreenMode ? 'Sair da Tela Cheia' : 'Tela Cheia'}
      >
        {isFullscreenMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
      </button>
    </div>
  );
};
