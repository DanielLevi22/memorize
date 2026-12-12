import type React from 'react';
import { Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';
import type { TextResource } from '../../types';

interface DeleteLineDialogProps {
  deletingLineIdx: number | null;
  setDeletingLineIdx: React.Dispatch<React.SetStateAction<number | null>>;
  selectedText: TextResource;
  handleDeleteLine: (idx: number) => Promise<void>;
}

/** Confirmação para apagar uma linha. */
export const DeleteLineDialog: React.FC<DeleteLineDialogProps> = ({
  deletingLineIdx,
  setDeletingLineIdx,
  selectedText,
  handleDeleteLine,
}) => {
  return (
    <Dialog open={deletingLineIdx !== null} onOpenChange={(open) => !open && setDeletingLineIdx(null)}>
      <DialogContent className="bg-card border-border max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground font-black">
            <Trash2 className="text-destructive" size={16} />
            Excluir frase?
          </DialogTitle>
        </DialogHeader>
        {deletingLineIdx !== null && selectedText?.lines[deletingLineIdx] && (
          <div className="space-y-3 pt-1">
            <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
              A seguinte frase será removida permanentemente:
            </p>
            <div className="bg-muted/50 border border-border rounded-xl p-3 space-y-1">
              <p className="text-sm font-semibold text-foreground leading-relaxed line-clamp-3">
                {selectedText.lines[deletingLineIdx].original}
              </p>
              {selectedText.lines[deletingLineIdx].translated && (
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {selectedText.lines[deletingLineIdx].translated}
                </p>
              )}
            </div>
          </div>
        )}
        <DialogFooter className="flex justify-end gap-3 pt-3 border-t border-border/40 mt-2">
          <Button
            variant="outline"
            onClick={() => setDeletingLineIdx(null)}
            className="rounded-xl font-bold text-xs"
          >
            Cancelar
          </Button>
          <Button
            onClick={() => {
              if (deletingLineIdx !== null) {
                handleDeleteLine(deletingLineIdx);
                setDeletingLineIdx(null);
              }
            }}
            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground rounded-xl font-bold text-xs gap-1.5"
          >
            <Trash2 size={12} /> Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
