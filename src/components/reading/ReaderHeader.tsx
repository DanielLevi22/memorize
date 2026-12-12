import type React from 'react';
import { ArrowLeft, EyeOff } from 'lucide-react';
import type { TextResource } from '../../types';

interface ReaderHeaderProps {
  setSelectedTextId: React.Dispatch<React.SetStateAction<string | null>>;
  stopPlayback: () => void;
  selectedText: TextResource;
  masteredCount: number;
  setActiveReaderTab: React.Dispatch<React.SetStateAction<"lineByLine" | "textAudio" | "vitrine">>;
  activeReaderTab: "lineByLine" | "textAudio" | "vitrine";
  setIsZenMode: (zen: boolean) => void;
}

/** Cabeçalho da leitura aberta: título, abas e ações. */
export const ReaderHeader: React.FC<ReaderHeaderProps> = ({
  setSelectedTextId,
  stopPlayback,
  selectedText,
  masteredCount,
  setActiveReaderTab,
  activeReaderTab,
  setIsZenMode,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2 md:px-6 py-4 border-b border-border">
      <div className="flex items-center gap-3">
        <button
          onClick={() => { setSelectedTextId(null); stopPlayback(); }}
          className="p-2 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer border border-border bg-card shadow-sm"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="flex flex-col">
          <h2 className="font-extrabold text-md text-foreground tracking-tight">{selectedText.title}</h2>
          <span className="text-[10px] text-muted-foreground font-semibold">
            Frases {masteredCount}/{selectedText.lines.length}
          </span>
        </div>
      </div>

      {/* Tabs & Focus button */}
      <div className="flex items-center gap-2">
        <div className="flex items-center bg-muted/50 border border-border rounded-xl p-1 gap-1">
          <button
            onClick={() => { setActiveReaderTab('lineByLine'); stopPlayback(); }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeReaderTab === 'lineByLine'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            Linha a Linha
          </button>
          <button
            onClick={() => { setActiveReaderTab('textAudio'); stopPlayback(); }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeReaderTab === 'textAudio'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            Texto + Áudio
          </button>
          <button
            onClick={() => { setActiveReaderTab('vitrine'); stopPlayback(); }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeReaderTab === 'vitrine'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            Vitrine de Leitura
          </button>
        </div>
        
        {activeReaderTab === 'textAudio' && (
          <button
            onClick={() => setIsZenMode(true)}
            className="p-2 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer border border-border bg-card shadow-sm h-[38px] w-[38px] flex items-center justify-center"
            title="Modo Foco (Zen Mode)"
          >
            <EyeOff size={15} />
          </button>
        )}
      </div>
    </div>
  );
};
