import type React from 'react';
import { BookOpen, FileText, Music, Mic, Ear } from 'lucide-react';
import type { TranscriptionLine, AudioTrack } from '../../types';
import type { LyricsViewMode } from './types';

interface PracticeModeBarProps {
  setTranscriptionViewMode: React.Dispatch<React.SetStateAction<LyricsViewMode>>;
  stopSpeechRecognition: () => void;
  setIsEditingLyrics: React.Dispatch<React.SetStateAction<boolean>>;
  transcriptionViewMode: LyricsViewMode;
  isEditingLyrics: boolean;
  displayedLines: { id: any; text: any; translation: any; startTime: any; endTime: any; difficulty: any; words: any; }[] | TranscriptionLine[];
  activeTrack: AudioTrack;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setIsShadowingOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Escolha do modo de prática e shadowing. */
export const PracticeModeBar: React.FC<PracticeModeBarProps> = ({
  setTranscriptionViewMode,
  stopSpeechRecognition,
  setIsEditingLyrics,
  transcriptionViewMode,
  isEditingLyrics,
  displayedLines,
  activeTrack,
  audioRef,
  setIsPlaying,
  setIsShadowingOpen,
}) => {
  return (
    <div className="flex flex-wrap items-center gap-1.5 bg-muted/40 border border-border/30 rounded-xl p-1 max-w-full">
      <button
        type="button"
        onClick={() => {
          setTranscriptionViewMode('normal');
          stopSpeechRecognition();
          setIsEditingLyrics(false);
        }}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
          transcriptionViewMode === 'normal' && !isEditingLyrics
            ? 'bg-primary text-primary-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
        }`}
      >
        <FileText size={12} />
        <span>Padrão</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setTranscriptionViewMode('reading');
          stopSpeechRecognition();
          setIsEditingLyrics(false);
        }}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
          transcriptionViewMode === 'reading' && !isEditingLyrics
            ? 'bg-primary text-primary-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
        }`}
      >
        <BookOpen size={12} />
        <span>Leitura</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setTranscriptionViewMode('playback');
          stopSpeechRecognition();
          setIsEditingLyrics(false);
        }}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
          transcriptionViewMode === 'playback' && !isEditingLyrics
            ? 'bg-primary text-primary-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
        }`}
      >
        <Music size={12} />
        <span>Playback / Karaokê</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setTranscriptionViewMode('pronunciation');
          setIsEditingLyrics(false);
        }}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
          transcriptionViewMode === 'pronunciation' && !isEditingLyrics
            ? 'bg-primary text-primary-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
        }`}
      >
        <Mic size={12} />
        <span>Desafio de Pronúncia</span>
      </button>

      {displayedLines.length > 0 && activeTrack && (
        <button
          type="button"
          onClick={() => {
            setTranscriptionViewMode('normal');
            stopSpeechRecognition();
            audioRef.current?.pause();
            setIsPlaying(false);
            setIsShadowingOpen(true);
          }}
          title="Ouvir cada frase e repetir, em sequência"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer text-muted-foreground hover:text-foreground hover:bg-muted/40"
        >
          <Ear size={12} />
          <span>Shadowing</span>
        </button>
      )}
    </div>
  );
};
