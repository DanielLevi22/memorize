import type React from 'react';
import { Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';
import type { TextResource } from '../../types';

interface TitleSuggestionDialogProps {
  isTitleSuggestionModalOpen: boolean;
  setIsTitleSuggestionModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectedText: TextResource;
  pdfSuggestedTitleInput: string;
  setPdfSuggestedTitleInput: React.Dispatch<React.SetStateAction<string>>;
  setPdfSuggestedTitle: React.Dispatch<React.SetStateAction<string | null>>;
  handleConfirmSuggestedTitle: () => Promise<void>;
}

/** Confirma o título sugerido a partir do PDF. */
export const TitleSuggestionDialog: React.FC<TitleSuggestionDialogProps> = ({
  isTitleSuggestionModalOpen,
  setIsTitleSuggestionModalOpen,
  selectedText,
  pdfSuggestedTitleInput,
  setPdfSuggestedTitleInput,
  setPdfSuggestedTitle,
  handleConfirmSuggestedTitle,
}) => {
  return (
    <Dialog open={isTitleSuggestionModalOpen} onOpenChange={(open) => !open && setIsTitleSuggestionModalOpen(false)}>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground font-black">
            <Sparkles className="text-primary animate-pulse" size={18} />
            Usar Título Sugerido?
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Foi detectado um título no PDF extraído. Deseja atualizar o título do texto atual (<strong>{selectedText?.title}</strong>) para o sugerido?
          </p>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Título Sugerido do PDF
            </label>
            <input
              type="text"
              className="w-full bg-muted border border-border text-foreground px-4 py-2.5 rounded-xl text-sm outline-none focus:border-primary/50 font-semibold transition-colors"
              value={pdfSuggestedTitleInput}
              onChange={(e) => setPdfSuggestedTitleInput(e.target.value)}
              placeholder="Ex: Título do PDF..."
            />
          </div>
          <DialogFooter className="flex justify-end gap-3 pt-3 border-t border-border/40 mt-4">
            <Button
              variant="outline"
              onClick={() => {
                setIsTitleSuggestionModalOpen(false);
                setPdfSuggestedTitle(null);
                setPdfSuggestedTitleInput('');
              }}
              className="rounded-xl font-bold text-xs"
            >
              Manter Atual
            </Button>
            <Button
              onClick={handleConfirmSuggestedTitle}
              disabled={!pdfSuggestedTitleInput.trim()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold text-xs"
            >
              Usar Novo Título
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
};
