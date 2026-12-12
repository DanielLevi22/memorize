import type React from 'react';
import { Trash2 } from 'lucide-react';
import type { ReadingCollection } from '../../types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';

interface DeleteCollectionDialogProps {
  deletingCollection: ReadingCollection | null;
  setDeletingCollection: React.Dispatch<React.SetStateAction<ReadingCollection | null>>;
  associatedReadingsCount: number;
  handleDeleteCollection: (cascade: boolean) => Promise<void>;
}

/** Exclusão de coleção, com ou sem as leituras. */
export const DeleteCollectionDialog: React.FC<DeleteCollectionDialogProps> = ({
  deletingCollection,
  setDeletingCollection,
  associatedReadingsCount,
  handleDeleteCollection,
}) => {
  return (
    <Dialog open={!!deletingCollection} onOpenChange={(open) => !open && setDeletingCollection(null)}>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground font-black">
            <Trash2 className="text-destructive" size={18} />
            Excluir Coleção
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 pt-2 text-foreground">
          <p className="text-sm font-semibold">
            Tem certeza de que deseja excluir a coleção <strong className="text-primary">{deletingCollection?.title}</strong>?
          </p>
          {associatedReadingsCount > 0 ? (
            <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold p-3.5 rounded-xl space-y-2">
              <p className="font-bold flex items-center gap-1.5">
                ⚠️ Atenção: Esta coleção contém {associatedReadingsCount} texto{associatedReadingsCount > 1 ? 's' : ''}.
              </p>
              <p className="font-medium text-muted-foreground leading-relaxed">
                Você pode excluir tudo (incluindo todos os textos dentro dela) ou excluir apenas a pasta e manter os textos na biblioteca principal.
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground font-semibold">
              Esta coleção está vazia. Nenhuma lição será afetada.
            </p>
          )}
        </div>
        <DialogFooter className="flex flex-col sm:flex-row justify-end gap-2.5 pt-4 border-t border-border/40 mt-4">
          <Button
            variant="outline"
            onClick={() => setDeletingCollection(null)}
            className="rounded-xl font-bold text-xs w-full sm:w-auto order-3 sm:order-1"
          >
            Cancelar
          </Button>
          
          {associatedReadingsCount > 0 && (
            <Button
              onClick={() => handleDeleteCollection(false)}
              className="bg-muted hover:bg-muted/80 text-foreground border border-border rounded-xl font-bold text-xs w-full sm:w-auto order-2"
            >
              Excluir apenas a pasta
            </Button>
          )}
          
          <Button
            onClick={() => handleDeleteCollection(true)}
            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground rounded-xl font-bold text-xs w-full sm:w-auto order-1 sm:order-3"
          >
            {associatedReadingsCount > 0 ? 'Excluir tudo' : 'Excluir pasta'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
