import type React from 'react';
import { HelpCircle } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from '../ui/dialog';
import { Button } from '../ui/button';

interface SyncInstructionsDialogProps {
  isSyncInstructionsOpen: boolean;
  setIsSyncInstructionsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  startManualSyncAfterConfirm: () => void;
}

/** Instruções da sincronização manual. */
export const SyncInstructionsDialog: React.FC<SyncInstructionsDialogProps> = ({
  isSyncInstructionsOpen,
  setIsSyncInstructionsOpen,
  startManualSyncAfterConfirm,
}) => {
  return (
    <Dialog open={isSyncInstructionsOpen} onOpenChange={setIsSyncInstructionsOpen}>
      <DialogContent className="sm:max-w-[460px] bg-card border border-border text-foreground p-6 rounded-2xl shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-black tracking-tight text-foreground flex items-center gap-2">
            <div className="p-1.5 bg-primary/10 text-primary rounded-lg">
              <HelpCircle size={16} />
            </div>
            Passo a Passo: Sincronização Manual
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground font-semibold">
            Siga as instruções abaixo para sincronizar a letra com o áudio da música.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 pt-3 text-xs leading-relaxed font-medium text-muted-foreground">
          <div className="flex gap-2.5">
            <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px] shrink-0">1</span>
            <p>O áudio começará a tocar do início e a primeira frase ficará destacada em roxo/azul aguardando a sua marcação.</p>
          </div>
          <div className="flex gap-2.5">
            <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px] shrink-0">2</span>
            <p>No momento exato em que a frase destacada for falada/cantada, pressione a tecla <kbd className="bg-muted px-1.5 py-0.5 rounded border border-border/45 font-mono text-[9px] text-foreground font-bold">ESPAÇO</kbd>, <kbd className="bg-muted px-1.5 py-0.5 rounded border border-border/45 font-mono text-[9px] text-foreground font-bold">ENTER</kbd> ou clique no botão <strong>Carimbar Linha</strong>.</p>
          </div>
          <div className="flex gap-2.5">
            <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px] shrink-0">3</span>
            <p>A frase seguinte ficará destacada automaticamente. Repita o processo até carimbar todas as frases da música.</p>
          </div>
          <div className="flex gap-2.5">
            <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px] shrink-0">4</span>
            <p>Se errar ou passar do ponto, pressione a tecla <kbd className="bg-muted px-1.5 py-0.5 rounded border border-border/45 font-mono text-[9px] text-foreground font-bold">BACKSPACE</kbd> ou clique em <strong>Desfazer Marco</strong> para retroceder e refazer a marcação da frase anterior.</p>
          </div>
        </div>

        <DialogFooter className="pt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setIsSyncInstructionsOpen(false)}
            className="hover:bg-muted text-foreground font-bold rounded-xl text-xs h-10 cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={startManualSyncAfterConfirm}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-extrabold rounded-xl text-xs h-10 px-5 cursor-pointer shadow-lg shadow-primary/15 flex items-center gap-1.5"
          >
            Começar Sincronia 🚀
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
