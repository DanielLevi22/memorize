import type React from 'react';
import { Maximize2 } from 'lucide-react';
import type { TextResource } from '../../types';

interface ZenReaderHeaderProps {
  zenTheme: "default" | "sepia" | "dark-matte";
  selectedText: TextResource;
  handleSetZenTheme: (theme: "default" | "sepia" | "dark-matte") => void;
  setIsZenMode: (zen: boolean) => void;
}

/** Cabeçalho flutuante do modo tela cheia. */
export const ZenReaderHeader: React.FC<ZenReaderHeaderProps> = ({
  zenTheme,
  selectedText,
  handleSetZenTheme,
  setIsZenMode,
}) => {
  return (
    <div className={`flex justify-between items-center px-4 py-3 border-b sticky top-0 z-30 animate-fadeIn transition-all duration-300 ${
      zenTheme === 'sepia'
        ? 'bg-[#f4ecd8] border-[#8b5a2b]/20 text-[#5c4033]'
        : zenTheme === 'dark-matte'
        ? 'bg-[#1a1c23] border-white/10 text-[#cbd5e1]'
        : 'bg-card/65 backdrop-blur-md border-border text-foreground'
    }`}>
      <div className="flex items-center gap-2">
        <span className={`w-2.5 h-2.5 rounded-full animate-pulse ${
          zenTheme === 'sepia'
            ? 'bg-[#8b5a2b]'
            : zenTheme === 'dark-matte'
            ? 'bg-[#51afef]'
            : 'bg-primary'
        }`} />
        <span className="text-xs font-black uppercase tracking-widest truncate max-w-[150px] sm:max-w-xs">{selectedText.title}</span>
      </div>
      
      {/* Theme Selector & Exit Button */}
      <div className="flex items-center gap-3">
        <div className={`flex items-center rounded-lg p-0.5 gap-1 border ${
          zenTheme === 'sepia'
            ? 'bg-[#8b5a2b]/5 border-[#8b5a2b]/20'
            : zenTheme === 'dark-matte'
            ? 'bg-white/5 border-white/10'
            : 'bg-muted border-border'
        }`}>
          {(['default', 'sepia', 'dark-matte'] as const).map((t) => (
            <button
              key={t}
              onClick={() => handleSetZenTheme(t)}
              className={`px-2 py-1 rounded text-[9px] font-black uppercase tracking-wider cursor-pointer transition-all ${
                zenTheme === t
                  ? (
                      t === 'sepia'
                        ? 'bg-[#8b5a2b] text-[#f4ecd8]'
                        : t === 'dark-matte'
                        ? 'bg-[#51afef] text-[#1a1c23]'
                        : 'bg-primary text-primary-foreground'
                    )
                  : (
                      t === 'sepia'
                        ? 'text-[#5c4033]/70 hover:text-[#5c4033]'
                        : t === 'dark-matte'
                        ? 'text-[#cbd5e1]/70 hover:text-[#cbd5e1]'
                        : 'text-muted-foreground hover:text-foreground'
                    )
              }`}
            >
              {t === 'default' ? 'Padrão' : t === 'sepia' ? 'Sépia' : 'Matte'}
            </button>
          ))}
        </div>

        <button
          onClick={() => setIsZenMode(false)}
          className={`px-3 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer border shadow-sm flex items-center gap-1 uppercase tracking-wider ${
            zenTheme === 'sepia'
              ? 'bg-[#8b5a2b] text-[#f4ecd8] border-[#8b5a2b] hover:bg-[#8b5a2b]/90'
              : zenTheme === 'dark-matte'
              ? 'bg-[#51afef] text-[#1a1c23] border-[#51afef] hover:bg-[#51afef]/90'
              : 'bg-primary text-primary-foreground border-border hover:bg-primary/95'
          }`}
        >
          <Maximize2 size={10} /> Sair do Foco
        </button>
      </div>
    </div>
  );
};
