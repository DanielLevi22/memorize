import type React from 'react';
import { FolderPlus } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';

interface CreateCollectionDialogProps {
  isCreatingCollection: boolean;
  setIsCreatingCollection: React.Dispatch<React.SetStateAction<boolean>>;
  newCollectionTitle: string;
  setNewCollectionTitle: React.Dispatch<React.SetStateAction<string>>;
  newCollectionDescription: string;
  setNewCollectionDescription: React.Dispatch<React.SetStateAction<string>>;
  handleCreateCollection: () => Promise<void>;
}

/** Criação de coleção. */
export const CreateCollectionDialog: React.FC<CreateCollectionDialogProps> = ({
  isCreatingCollection,
  setIsCreatingCollection,
  newCollectionTitle,
  setNewCollectionTitle,
  newCollectionDescription,
  setNewCollectionDescription,
  handleCreateCollection,
}) => {
  return (
    <Dialog open={isCreatingCollection} onOpenChange={setIsCreatingCollection}>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground font-black">
            <FolderPlus className="text-primary" size={18} />
            Criar Nova Coleção
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Nome da Coleção
            </label>
            <input
              type="text"
              placeholder="Ex: Livro Jack Hannaford, Curso de Inglês..."
              className="w-full bg-muted border border-border text-foreground px-4 py-2.5 rounded-xl text-sm outline-none focus:border-primary/50 font-semibold transition-colors"
              value={newCollectionTitle}
              onChange={(e) => setNewCollectionTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Descrição (Opcional)
            </label>
            <textarea
              placeholder="Ex: Textos para estudar durante esta semana..."
              className="w-full bg-muted border border-border text-foreground p-3 rounded-xl text-sm outline-none focus:border-primary/50 min-h-[80px] resize-none leading-relaxed transition-colors"
              value={newCollectionDescription}
              onChange={(e) => setNewCollectionDescription(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter className="flex justify-end gap-3 pt-4 border-t border-border/40 mt-4">
          <Button
            variant="outline"
            onClick={() => {
              setIsCreatingCollection(false);
              setNewCollectionTitle('');
              setNewCollectionDescription('');
            }}
            className="rounded-xl font-bold text-xs"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleCreateCollection}
            disabled={!newCollectionTitle.trim()}
            className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold text-xs"
          >
            Criar Coleção
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
