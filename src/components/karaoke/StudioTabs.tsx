import type React from 'react';
import { FileText, Settings2 } from 'lucide-react';
import type { TranscriptionLine, TextResource } from '../../types';

interface StudioTabsProps {
  setTranscriptionTab: React.Dispatch<React.SetStateAction<"view" | "sync" | "adjust">>;
  transcriptionTab: "view" | "sync" | "adjust";
  handleLoadTextToTempLines: () => TranscriptionLine[];
  handleToggleReadingVisibility: () => Promise<void>;
  activeReadingText: TextResource | null | undefined;
}

/** Abas do estúdio de letras: ver, ajustar e ações gerais. */
export const StudioTabs: React.FC<StudioTabsProps> = ({
  setTranscriptionTab,
  transcriptionTab,
  handleLoadTextToTempLines,
  handleToggleReadingVisibility,
  activeReadingText,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4 w-full relative z-20">
      <div className="flex flex-wrap items-center gap-1.5 bg-muted/40 border border-border/30 rounded-xl p-1 shrink-0">
        <button
          type="button"
          onClick={() => setTranscriptionTab('view')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
            transcriptionTab === 'view'
              ? 'bg-primary text-primary-foreground shadow-sm animate-fadeIn'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
          }`}
        >
          <FileText size={12} />
          <span>Letra Texto</span>
        </button>
        <button
          type="button"
          onClick={() => {
            handleLoadTextToTempLines();
            setTranscriptionTab('adjust');
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
            transcriptionTab === 'adjust'
              ? 'bg-primary text-primary-foreground shadow-sm animate-fadeIn'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
          }`}
        >
          <Settings2 size={12} />
          <span>Ajustar Frases (Tempos)</span>
        </button>
      </div>

      {/* Toggle Visibilidade nas Leituras */}
      <button
        type="button"
        onClick={handleToggleReadingVisibility}
        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm border ${
          activeReadingText?.showInReadings
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
            : 'bg-card border-border hover:text-foreground hover:bg-muted text-muted-foreground'
        }`}
      >
        <span>📖 {activeReadingText?.showInReadings ? 'Visível nas Leituras' : 'Oculto nas Leituras'}</span>
        {activeReadingText?.showInReadings && activeReadingText?.collectionId && (
          <span className="text-[8px] opacity-75 font-semibold leading-none self-center normal-case">
            (na pasta)
          </span>
        )}
      </button>
    </div>
  );
};
