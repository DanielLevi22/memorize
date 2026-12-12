import type React from 'react';
import { Trash2 } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from '../ui/dialog';
import { Button } from '../ui/button';

interface DeleteLyricsDialogProps {
  isConfirmDeleteLyricsModalOpen: boolean;
  setIsConfirmDeleteLyricsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleDeleteLyrics: () => Promise<void>;
}

/** Confirmação para apagar a letra. */
export const DeleteLyricsDialog: React.FC<DeleteLyricsDialogProps> = ({
  isConfirmDeleteLyricsModalOpen,
  setIsConfirmDeleteLyricsModalOpen,
  handleDeleteLyrics,
}) => {
  return (
    <Dialog open={isConfirmDeleteLyricsModalOpen} onOpenChange={setIsConfirmDeleteLyricsModalOpen}>
      <DialogContent className="sm:max-w-[420px] bg-card border border-border text-foreground p-6 rounded-2xl shadow-2xl flex flex-col justify-start text-left space-y-4">
        <DialogHeader className="space-y-2">
          <DialogTitle className="text-base font-black tracking-tight text-foreground flex items-center gap-2">
            <div className="p-1.5 bg-rose-500/10 text-rose-500 rounded-lg">
              <Trash2 size={16} />
            </div>
            <span>Excluir a transcrição desta música?</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground leading-normal font-semibold text-left">
            Serão apagadas a letra original, a tradução e todas as marcações de tempo — inclusive o que ainda não foi salvo. <strong className="text-foreground">A faixa de áudio é mantida</strong>, e a música continua na playlist. Você poderá transcrever, digitar ou importar a letra de novo depois.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex items-center gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsConfirmDeleteLyricsModalOpen(false)}
            className="flex-1 border-border/60 hover:bg-muted text-foreground font-extrabold text-xs h-10 rounded-xl cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleDeleteLyrics}
            className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs h-10 rounded-xl shadow-lg shadow-rose-500/10 cursor-pointer"
          >
            Confirmar e Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
