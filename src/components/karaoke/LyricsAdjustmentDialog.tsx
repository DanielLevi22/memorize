import type React from 'react';
import { Languages } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from '../ui/dialog';
import { Button } from '../ui/button';

interface LyricsAdjustmentDialogProps {
  isAdjustmentModalOpen: boolean;
  setIsAdjustmentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pastedOriginalLyrics: string;
  setPastedOriginalLyrics: React.Dispatch<React.SetStateAction<string>>;
  handleAlignOriginalLyricsWithAi: () => Promise<void>;
  handleAlignOriginalLyricsOffline: () => Promise<void>;
}

/** Alinha a transcrição com a letra oficial colada. */
export const LyricsAdjustmentDialog: React.FC<LyricsAdjustmentDialogProps> = ({
  isAdjustmentModalOpen,
  setIsAdjustmentModalOpen,
  pastedOriginalLyrics,
  setPastedOriginalLyrics,
  handleAlignOriginalLyricsWithAi,
  handleAlignOriginalLyricsOffline,
}) => {
  return (
    <Dialog open={isAdjustmentModalOpen} onOpenChange={setIsAdjustmentModalOpen}>
      <DialogContent className="sm:max-w-[550px] bg-card border border-border text-foreground p-6 rounded-2xl shadow-2xl flex flex-col justify-start text-left space-y-4 animate-scaleUp">
        <DialogHeader className="space-y-2">
          <DialogTitle className="text-base font-black tracking-tight text-foreground flex items-center gap-2">
            <div className="p-1.5 bg-primary/10 text-primary rounded-lg">
              <Languages size={16} />
            </div>
            <span>Letra / Tradução - Ajuste Fino</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground leading-normal font-semibold text-left">
            Cole a letra original oficial da música. O sistema sincronizará os versos com as marcações de tempo do Whisper e gerará a tradução em português correspondente automaticamente.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 flex flex-col space-y-3">
          <div className="flex-1 flex flex-col space-y-2">
            <label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">
              Cole a Letra Original Oficial (linha por linha):
            </label>
            <textarea
              value={pastedOriginalLyrics}
              onChange={(e) => setPastedOriginalLyrics(e.target.value)}
              placeholder="Exemplo:&#10;First original line&#10;Second original line"
              className="flex-1 min-h-[220px] w-full bg-muted/20 border border-border/40 rounded-xl p-3 text-xs font-medium resize-none focus:outline-none focus:border-primary/50 text-foreground placeholder:text-muted-foreground/45 transition-all select-text"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2 shrink-0">
            <Button
              onClick={handleAlignOriginalLyricsWithAi}
              disabled={!pastedOriginalLyrics.trim()}
              className="flex-1 bg-primary hover:bg-primary/95 text-primary-foreground font-extrabold text-xs h-11 rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all"
            >
              Sincronizar com IA (Gemini)
            </Button>
            <Button
              onClick={handleAlignOriginalLyricsOffline}
              disabled={!pastedOriginalLyrics.trim()}
              variant="outline"
              className="flex-1 border-emerald-600/30 bg-emerald-600/5 hover:bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs h-11 rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all"
            >
              Alinhar Offline (Grátis)
            </Button>
          </div>
          
          <p className="text-[9px] text-muted-foreground text-center font-semibold pt-1">
            Nota: A tradução em português será gerada e associada automaticamente após o alinhamento da letra.
          </p>
        </div>

        <DialogFooter className="flex items-center gap-2 pt-2 border-t border-border/20 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsAdjustmentModalOpen(false)}
            className="w-full border-border/60 hover:bg-muted text-foreground font-extrabold text-xs h-10 rounded-xl cursor-pointer"
          >
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
