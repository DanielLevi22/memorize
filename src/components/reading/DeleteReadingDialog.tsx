import type React from 'react';
import { Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';
import { Button } from '../ui/button';

interface DeleteReadingDialogProps {
  textToDelete: string | null;
  setTextToDelete: React.Dispatch<React.SetStateAction<string | null>>;
  confirmDeleteReading: () => Promise<void>;
}

/** Confirmação para apagar uma leitura. */
export const DeleteReadingDialog: React.FC<DeleteReadingDialogProps> = ({
  textToDelete,
  setTextToDelete,
  confirmDeleteReading,
}) => {
  return (
    <Dialog open={!!textToDelete} onOpenChange={(open) => !open && setTextToDelete(null)}>
      <DialogContent className="sm:max-w-[400px] text-center flex flex-col items-center p-6 gap-6">
        <div className="h-16 w-16 rounded-full bg-destructive/10 flex items-center justify-center text-destructive">
          <Trash2 size={28} />
        </div>
        <DialogHeader className="space-y-2 flex flex-col items-center">
          <DialogTitle className="text-xl font-extrabold text-foreground tracking-tight">
            Excluir Texto
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground font-medium max-w-[280px]">
            Tem certeza que deseja apagar este texto? Essa ação é permanente.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col sm:flex-row w-full gap-3 pt-2">
          <Button
            variant="outline"
            className="flex-1 font-bold h-11 rounded-xl"
            onClick={() => setTextToDelete(null)}
          >
            Cancelar
          </Button>
          <Button
            variant="destructive"
            className="flex-1 font-bold h-11 rounded-xl shadow-sm"
            onClick={confirmDeleteReading}
          >
            Sim, excluir
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
