import type React from 'react';
import { Mic, Volume2, Pause, Play, Square } from 'lucide-react';
import type { TextResource } from '../../types';

interface ReaderPlayerBarProps {
  isPronunciationMode: boolean;
  handleStartSpeechRecognition: (targetIndexOverride?: number | undefined) => void;
  isListeningSpeech: boolean;
  isZenMode: boolean;
  zenTheme: "default" | "sepia" | "dark-matte";
  activeLineIdx: number;
  selectedText: TextResource;
  speakSentenceOrSelection: (lineText: string) => void;
  speedSelector: React.ReactNode;
  togglePronunciationMode: () => void;
  readingPracticeMode: "none" | "speaking" | "writing";
  speakText: (text: string) => void;
  stopPlayback: () => void;
  setReadingPracticeMode: React.Dispatch<React.SetStateAction<"none" | "speaking" | "writing">>;
  togglePlayPause: () => void;
  isPlaying: boolean;
}

/** Controles de reprodução no rodapé da leitura. */
export const ReaderPlayerBar: React.FC<ReaderPlayerBarProps> = ({
  isPronunciationMode,
  handleStartSpeechRecognition,
  isListeningSpeech,
  isZenMode,
  zenTheme,
  activeLineIdx,
  selectedText,
  speakSentenceOrSelection,
  speedSelector,
  togglePronunciationMode,
  readingPracticeMode,
  speakText,
  stopPlayback,
  setReadingPracticeMode,
  togglePlayPause,
  isPlaying,
}) => {
  return (
    <div className="max-w-4xl mx-auto flex items-center justify-between gap-4 w-full">
      {isPronunciationMode ? (
        /* --- PRONUNCIATION CONTROLS --- */
        <div className="flex items-center justify-between gap-4 w-full">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleStartSpeechRecognition()}
                className={`p-3 rounded-full transition-colors cursor-pointer shadow-lg ${
                  isListeningSpeech
                    ? 'bg-red-600 text-white animate-pulse ring-4 ring-red-600/30'
                    : (
                        isZenMode && zenTheme === 'sepia'
                          ? 'bg-[#8b5a2b] text-[#f4ecd8] hover:bg-[#8b5a2b]/90'
                          : isZenMode && zenTheme === 'dark-matte'
                          ? 'bg-[#51afef] text-[#1a1c23] hover:bg-[#51afef]/90'
                          : 'bg-primary text-primary-foreground hover:bg-primary/90'
                      )
                }`}
                title={isListeningSpeech ? 'Parar microfone' : 'Gravar pronúncia'}
              >
                <Mic size={18} />
              </button>
              <button
                onClick={() => {
                  if (activeLineIdx >= 0 && selectedText) {
                    speakSentenceOrSelection(selectedText.lines[activeLineIdx].original);
                  }
                }}
                className={`p-2 rounded-xl transition-colors cursor-pointer border ${
                  isZenMode && zenTheme === 'sepia'
                    ? 'border-[#8b5a2b]/30 hover:bg-[#8b5a2b]/10 text-[#5c4033]'
                    : isZenMode && zenTheme === 'dark-matte'
                    ? 'border-white/10 hover:bg-white/10 text-[#cbd5e1]'
                    : 'border-border hover:bg-muted text-muted-foreground hover:text-foreground'
                }`}
                title="Ouvir frase atual"
                disabled={activeLineIdx < 0}
              >
                <Volume2 size={16} />
              </button>
            </div>
            {speedSelector}
          </div>

          <div className="flex-1 text-center hidden md:flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Modo Pronúncia: leia a frase ativa. (Dica: clique com botão direito ou segure para ver a transcrição/tradução)</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={togglePronunciationMode}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                isZenMode && zenTheme === 'sepia'
                  ? 'bg-[#8b5a2b]/10 border-[#8b5a2b]/20 text-[#5c4033] hover:bg-[#8b5a2b]/20'
                  : isZenMode && zenTheme === 'dark-matte'
                  ? 'bg-white/5 border-white/10 text-[#cbd5e1] hover:bg-white/10'
                  : 'bg-destructive/10 border-destructive/20 text-destructive hover:bg-destructive/15'
              }`}
            >
              Parar Pronúncia
            </button>
          </div>
        </div>
      ) : readingPracticeMode === 'writing' ? (
        /* --- WRITING PRACTICE CONTROLS --- */
        <div className="flex items-center justify-between gap-4 w-full">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (activeLineIdx >= 0 && selectedText) {
                    speakText(selectedText.lines[activeLineIdx].original);
                  }
                }}
                className={`p-3 rounded-full transition-colors cursor-pointer shadow-lg ${
                  isZenMode && zenTheme === 'sepia'
                    ? 'bg-[#8b5a2b] text-[#f4ecd8] hover:bg-[#8b5a2b]/90'
                    : isZenMode && zenTheme === 'dark-matte'
                    ? 'bg-[#51afef] text-[#1a1c23] hover:bg-[#51afef]/90'
                    : 'bg-primary text-primary-foreground hover:bg-primary/90'
                }`}
                title="Ouvir frase atual"
                disabled={activeLineIdx < 0}
              >
                <Volume2 size={18} />
              </button>
            </div>
            {speedSelector}
          </div>

          <div className="flex-1 text-center hidden md:flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
            <span>Modo Escrita: ouça o áudio e digite o que ouviu.</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                stopPlayback();
                setReadingPracticeMode('none');
              }}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                isZenMode && zenTheme === 'sepia'
                  ? 'bg-[#8b5a2b]/10 border-[#8b5a2b]/20 text-[#5c4033] hover:bg-[#8b5a2b]/20'
                  : isZenMode && zenTheme === 'dark-matte'
                  ? 'bg-white/5 border-white/10 text-[#cbd5e1] hover:bg-white/10'
                  : 'bg-destructive/10 border-destructive/20 text-destructive hover:bg-destructive/15'
              }`}
            >
              Parar Escrita
            </button>
          </div>
        </div>
      ) : (
        /* --- STANDARD KARAOKE CONTROLS --- */
        <>
          <div className="flex items-center gap-2">
            <button
              onClick={togglePlayPause}
              className={`p-3 rounded-full transition-colors cursor-pointer shadow-lg ${
                isZenMode && zenTheme === 'sepia'
                  ? 'bg-[#8b5a2b] text-[#f4ecd8] hover:bg-[#8b5a2b]/90'
                  : isZenMode && zenTheme === 'dark-matte'
                  ? 'bg-[#51afef] text-[#1a1c23] hover:bg-[#51afef]/90'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90'
              }`}
              title={isPlaying ? 'Pausar' : 'Play'}
            >
              {isPlaying ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button
              onClick={stopPlayback}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isZenMode && zenTheme === 'sepia'
                  ? 'hover:bg-[#8b5a2b]/15 text-[#5c4033]/70 hover:text-[#5c4033]'
                  : isZenMode && zenTheme === 'dark-matte'
                  ? 'hover:bg-white/10 text-[#cbd5e1]/70 hover:text-[#cbd5e1]'
                  : 'hover:bg-muted text-muted-foreground hover:text-foreground'
              }`}
              title="Parar"
            >
              <Square size={16} />
            </button>
          </div>
          {speedSelector}
        </>
      )}
    </div>
  );
};
