import type React from 'react';
import { FileText } from 'lucide-react';
import type { ReadingCollection } from '../../types';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from '../ui/dialog';
import { Button } from '../ui/button';

interface ReadingFolderDialogProps {
  isFolderModalOpen: boolean;
  setIsFolderModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectedFolderId: string;
  setSelectedFolderId: React.Dispatch<React.SetStateAction<string>>;
  availableFolders: ReadingCollection[];
  newFolderName: string;
  setNewFolderName: React.Dispatch<React.SetStateAction<string>>;
  handleConfirmFolderSelection: () => Promise<void>;
}

/** Escolha da pasta ao mostrar a letra nas Leituras. */
export const ReadingFolderDialog: React.FC<ReadingFolderDialogProps> = ({
  isFolderModalOpen,
  setIsFolderModalOpen,
  selectedFolderId,
  setSelectedFolderId,
  availableFolders,
  newFolderName,
  setNewFolderName,
  handleConfirmFolderSelection,
}) => {
  return (
    <Dialog open={isFolderModalOpen} onOpenChange={setIsFolderModalOpen}>
      <DialogContent className="sm:max-w-[440px] bg-card border border-border text-foreground p-6 rounded-2xl shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-black tracking-tight text-foreground flex items-center gap-2">
            <div className="p-1.5 bg-primary/10 text-primary rounded-lg">
              <FileText size={16} />
            </div>
            Organizar em Pasta de Leitura
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground font-semibold">
            Escolha uma pasta (coleção) existente para adicionar este texto ou crie uma nova.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-3">
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
              Selecionar Pasta
            </label>
            <select
              value={selectedFolderId}
              onChange={(e) => setSelectedFolderId(e.target.value)}
              className="w-full bg-muted border border-border text-foreground px-3 py-2.5 rounded-xl text-xs outline-none focus:border-primary/50 font-semibold transition-colors"
            >
              <option value="loose">Texto Avulso (Sem pasta)</option>
              <option value="new">+ Criar Nova Pasta...</option>
              {availableFolders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  📁 {folder.title}
                </option>
              ))}
            </select>
          </div>

          {selectedFolderId === 'new' && (
            <div className="space-y-1.5 animate-fadeIn">
              <label className="text-[10px] font-bold text-primary uppercase tracking-wider">
                Nome da Nova Pasta
              </label>
              <input
                type="text"
                placeholder="Ex: Músicas do Roxette..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                className="w-full bg-muted border border-border text-foreground px-4 py-2.5 rounded-xl text-xs outline-none focus:border-primary/50 font-semibold transition-colors"
              />
            </div>
          )}
        </div>

        <DialogFooter className="pt-5 gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setIsFolderModalOpen(false)}
            className="hover:bg-muted text-foreground font-bold rounded-xl text-xs h-10 cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleConfirmFolderSelection}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-extrabold rounded-xl text-xs h-10 px-5 cursor-pointer shadow-lg shadow-primary/15"
          >
            Confirmar e Salvar 📖
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
