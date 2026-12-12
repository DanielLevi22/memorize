import type React from 'react';
import { Edit } from 'lucide-react';
import type { ReadingCollection } from '../../types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';

interface EditCollectionDialogProps {
  editingCollection: ReadingCollection | null;
  setEditingCollection: React.Dispatch<React.SetStateAction<ReadingCollection | null>>;
  editCollectionTitle: string;
  setEditCollectionTitle: React.Dispatch<React.SetStateAction<string>>;
  editCollectionDescription: string;
  setEditCollectionDescription: React.Dispatch<React.SetStateAction<string>>;
  handleSaveEditCollection: () => Promise<void>;
}

/** Edição de coleção. */
export const EditCollectionDialog: React.FC<EditCollectionDialogProps> = ({
  editingCollection,
  setEditingCollection,
  editCollectionTitle,
  setEditCollectionTitle,
  editCollectionDescription,
  setEditCollectionDescription,
  handleSaveEditCollection,
}) => {
  return (
    <Dialog open={!!editingCollection} onOpenChange={(open) => !open && setEditingCollection(null)}>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground font-black">
            <Edit className="text-primary" size={18} />
            Editar Coleção
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Nome da Coleção
            </label>
            <input
              type="text"
              className="w-full bg-muted border border-border text-foreground px-4 py-2.5 rounded-xl text-sm outline-none focus:border-primary/50 font-semibold transition-colors"
              value={editCollectionTitle}
              onChange={(e) => setEditCollectionTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Descrição (Opcional)
            </label>
            <textarea
              className="w-full bg-muted border border-border text-foreground p-3 rounded-xl text-sm outline-none focus:border-primary/50 min-h-[80px] resize-none leading-relaxed transition-colors"
              value={editCollectionDescription}
              onChange={(e) => setEditCollectionDescription(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter className="flex justify-end gap-3 pt-4 border-t border-border/40 mt-4">
          <Button
            variant="outline"
            onClick={() => setEditingCollection(null)}
            className="rounded-xl font-bold text-xs"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSaveEditCollection}
            disabled={!editCollectionTitle.trim()}
            className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold text-xs"
          >
            Salvar Alterações
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
