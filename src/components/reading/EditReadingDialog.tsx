import type React from 'react';
import { Pencil } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from '../ui/dialog';
import { Button } from '../ui/button';

interface EditReadingDialogProps {
  editingReading: { id: string; title: string; description?: string | undefined; } | null;
  setEditingReading: React.Dispatch<React.SetStateAction<{ id: string; title: string; description?: string | undefined; } | null>>;
  handleSaveEditReading: (e: React.FormEvent<Element>) => Promise<void>;
  editReadingTitle: string;
  setEditReadingTitle: React.Dispatch<React.SetStateAction<string>>;
  editReadingDescription: string;
  setEditReadingDescription: React.Dispatch<React.SetStateAction<string>>;
}

/** Edição do título e da descrição de uma leitura. */
export const EditReadingDialog: React.FC<EditReadingDialogProps> = ({
  editingReading,
  setEditingReading,
  handleSaveEditReading,
  editReadingTitle,
  setEditReadingTitle,
  editReadingDescription,
  setEditReadingDescription,
}) => {
  return (
    <Dialog open={!!editingReading} onOpenChange={(open) => !open && setEditingReading(null)}>
      <DialogContent className="sm:max-w-[460px] bg-card border border-border text-foreground p-6 rounded-2xl shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-black tracking-tight text-foreground flex items-center gap-2">
            <div className="p-1.5 bg-primary/10 text-primary rounded-lg">
              <Pencil size={15} />
            </div>
            Editar Texto
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground font-semibold">
            Altere o título ou a descrição do texto. O conteúdo das frases não será alterado.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSaveEditReading} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground block">Título *</label>
            <input
              type="text"
              required
              value={editReadingTitle}
              onChange={(e) => setEditReadingTitle(e.target.value)}
              className="w-full bg-muted/40 border border-transparent hover:border-border focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground rounded-xl h-10 px-3 text-sm font-semibold transition-all"
              placeholder="Título do texto"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground block">Descrição <span className="font-normal opacity-60">(opcional)</span></label>
            <textarea
              value={editReadingDescription}
              onChange={(e) => setEditReadingDescription(e.target.value)}
              rows={3}
              className="w-full bg-muted/40 border border-transparent hover:border-border focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground rounded-xl px-3 py-2.5 text-sm font-semibold transition-all resize-none"
              placeholder="Descrição ou anotação sobre este texto..."
            />
          </div>

          <DialogFooter className="pt-1 flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingReading(null)}
              className="w-full sm:w-auto border border-border hover:bg-muted text-muted-foreground hover:text-foreground font-semibold h-10 text-xs rounded-xl cursor-pointer"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!editReadingTitle.trim()}
              className="w-full sm:w-auto flex-1 bg-primary hover:bg-primary/95 text-primary-foreground font-bold h-10 text-xs rounded-xl cursor-pointer disabled:opacity-50"
            >
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
