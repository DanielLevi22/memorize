import type React from 'react';
import { Sparkles, RefreshCw } from 'lucide-react';
import { Dialog, DialogContent } from '../ui/dialog';
import { Button } from '../ui/button';

interface TranscriptionProgressDialogProps {
  isTranscribingAi: boolean;
  getProviderModalDetails: () => { title: string; description: string; };
  transcribingPercent: number;
  transcribingProgress: string;
  isTranscribeCancelledRef: React.RefObject<boolean>;
}

/** Andamento da transcrição, com cancelamento. */
export const TranscriptionProgressDialog: React.FC<TranscriptionProgressDialogProps> = ({
  isTranscribingAi,
  getProviderModalDetails,
  transcribingPercent,
  transcribingProgress,
  isTranscribeCancelledRef,
}) => {
  return (
    <Dialog open={isTranscribingAi} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-[420px] bg-card border border-border text-foreground p-6 rounded-2xl shadow-2xl flex flex-col items-center justify-center text-center space-y-4">
        <div className="relative w-16 h-16 flex items-center justify-center">
          {/* Outer rotating gradient ring */}
          <div className="absolute inset-0 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          {/* Inner glowing core */}
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary shadow-lg shadow-primary/20">
            <Sparkles size={20} className="animate-pulse" />
          </div>
        </div>
        <div className="space-y-1.5">
          <h3 className="text-sm font-black tracking-tight text-foreground uppercase">
            {getProviderModalDetails().title}
          </h3>
          <p className="text-[11px] text-muted-foreground leading-normal max-w-xs font-semibold">
            {getProviderModalDetails().description}
          </p>
        </div>
        <div className="w-full bg-muted/40 rounded-xl p-4 border border-border/30 space-y-3">
          <div className="flex items-center justify-between text-[10px] font-black text-muted-foreground uppercase">
            <span>Progresso</span>
            <span className="text-primary">{transcribingPercent}%</span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-violet-600 to-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${transcribingPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-center gap-2 text-xs font-black text-primary pt-1">
            <RefreshCw size={12} className="animate-spin" />
            <span>{transcribingProgress || "Iniciando processo..."}</span>
          </div>
        </div>
        <Button
          onClick={() => {
            isTranscribeCancelledRef.current = true;
          }}
          variant="outline"
          className="w-full border-border/60 hover:bg-muted text-foreground font-extrabold text-xs h-9 rounded-xl flex items-center justify-center cursor-pointer transition-all active:scale-[0.98]"
        >
          Cancelar Transcrição
        </Button>
      </DialogContent>
    </Dialog>
  );
};
