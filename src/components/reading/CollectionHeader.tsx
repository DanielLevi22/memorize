import type React from 'react';
import { ArrowLeft, Folder, Edit, Trash2, Plus } from 'lucide-react';
import type { ReadingCollection } from '../../types';
import { Button } from '../ui/button';

interface CollectionHeaderProps {
  setSelectedCollectionId: React.Dispatch<React.SetStateAction<string | null>>;
  activeCollection: ReadingCollection | undefined;
  handleOpenEditCollection: (e: React.MouseEvent<Element, MouseEvent>, collection: ReadingCollection) => void;
  handleOpenDeleteCollection: (e: React.MouseEvent<Element, MouseEvent>, collection: ReadingCollection) => Promise<void>;
  setIsImportModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Cabeçalho da coleção aberta. */
export const CollectionHeader: React.FC<CollectionHeaderProps> = ({
  setSelectedCollectionId,
  activeCollection,
  handleOpenEditCollection,
  handleOpenDeleteCollection,
  setIsImportModalOpen,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/85 pb-4">
      <div className="flex items-center gap-3">
        <button
          onClick={() => setSelectedCollectionId(null)}
          className="p-2 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer border border-border bg-card shadow-sm"
          title="Voltar para Biblioteca"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <Folder className="w-5 h-5 text-amber-500 fill-amber-500/20 flex-shrink-0" />
            <h2 className="font-extrabold text-md text-foreground tracking-tight truncate">
              {activeCollection?.title || 'Coleção'}
            </h2>
          </div>
          {activeCollection?.description && (
            <span className="text-xs text-muted-foreground font-semibold mt-0.5 line-clamp-1">
              {activeCollection.description}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        {activeCollection && (
          <>
            <Button
              variant="outline"
              onClick={(e) => handleOpenEditCollection(e, activeCollection)}
              className="text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-9"
            >
              <Edit size={14} /> Editar Pasta
            </Button>
            <Button
              variant="outline"
              onClick={(e) => handleOpenDeleteCollection(e, activeCollection)}
              className="hover:bg-destructive/10 text-muted-foreground hover:text-destructive text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-9 border border-border"
            >
              <Trash2 size={14} /> Excluir Pasta
            </Button>
          </>
        )}
        <Button
          onClick={() => setIsImportModalOpen(true)}
          className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-9"
        >
          <Plus size={14} /> Adicionar Texto
        </Button>
      </div>
    </div>
  );
};
