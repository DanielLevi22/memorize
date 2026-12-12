import type React from 'react';
import { Folder, Edit, Trash2 } from 'lucide-react';
import type { ReadingCollection, TextResource } from '../../types';

interface CollectionsGridProps {
  collections: ReadingCollection[];
  readings: TextResource[] | undefined;
  selectedThemeFilter: string;
  setSelectedCollectionId: React.Dispatch<React.SetStateAction<string | null>>;
  handleOpenEditCollection: (e: React.MouseEvent<Element, MouseEvent>, collection: ReadingCollection) => void;
  handleOpenDeleteCollection: (e: React.MouseEvent<Element, MouseEvent>, collection: ReadingCollection) => Promise<void>;
}

/** Grade de coleções da tela inicial de Leitura. */
export const CollectionsGrid: React.FC<CollectionsGridProps> = ({
  collections,
  readings,
  selectedThemeFilter,
  setSelectedCollectionId,
  handleOpenEditCollection,
  handleOpenDeleteCollection,
}) => {
  return (
    <div className="space-y-6">
      {/* Folders Section */}
      <div className="space-y-3">
        <h3 className="text-xs uppercase font-black tracking-wider text-muted-foreground/80 pl-1">
          Coleções ({collections.length})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 animate-fadeIn">
          {collections.map((col) => {
            const colReadings = (readings?.filter(r => r.collectionId === col.id) || [])
              .filter(r => selectedThemeFilter === 'all' || r.theme === selectedThemeFilter);
            
            if (selectedThemeFilter !== 'all' && colReadings.length === 0) return null;
            
            const totalTexts = colReadings.length;
            const totalLines = colReadings.reduce((sum, r) => sum + r.lines.length, 0);
            const masteredLines = colReadings.reduce((sum, r) => sum + r.lines.filter(l => l.mastered).length, 0);
            const progress = totalLines > 0 ? Math.round((masteredLines / totalLines) * 100) : 0;
            
            return (
              <div
                key={col.id}
                onClick={() => setSelectedCollectionId(col.id)}
                className="bg-card border border-border rounded-2xl p-4 hover:border-primary/30 transition-all duration-200 cursor-pointer group shadow-sm flex flex-col justify-between min-h-[140px] relative animate-fadeIn"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-3 bg-amber-500/10 dark:bg-amber-500/20 text-amber-500 rounded-xl group-hover:scale-105 transition-transform duration-200 flex-shrink-0">
                      <Folder className="w-5 h-5 fill-amber-500/20" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-foreground truncate group-hover:text-primary transition-colors leading-tight">
                        {col.title}
                      </h4>
                      {col.description && (
                        <p className="text-[11px] text-muted-foreground line-clamp-1 mt-1 font-medium leading-normal">
                          {col.description}
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => handleOpenEditCollection(e, col)}
                      className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer border border-border bg-card shadow-sm"
                      title="Editar Coleção"
                    >
                      <Edit size={12} />
                    </button>
                    <button
                      onClick={(e) => handleOpenDeleteCollection(e, col)}
                      className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer border border-border bg-card shadow-sm"
                      title="Excluir Coleção"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-black text-muted-foreground">
                    <span>{totalTexts} texto{totalTexts !== 1 ? 's' : ''}</span>
                    {totalTexts > 0 && <span>{progress}% concluído</span>}
                  </div>
                  {totalTexts > 0 ? (
                    <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  ) : (
                    <span className="text-[10px] text-muted-foreground/60 italic font-semibold pl-0.5 block">Coleção vazia</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
