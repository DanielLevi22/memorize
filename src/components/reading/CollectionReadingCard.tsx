import type React from 'react';
import { Film, Music, Tv, FileText, Pencil, Trash2, ChevronRight } from 'lucide-react';
import type { TextResource } from '../../types';

interface CollectionReadingCardProps {
  reading: TextResource;
  setSelectedTextId: React.Dispatch<React.SetStateAction<string | null>>;
  preview: string;
  progress: number;
  masteredCount: number;
  totalLines: number;
  handleOpenEditReading: (e: React.MouseEvent<Element, MouseEvent>, reading: TextResource) => void;
  handleDeleteReading: (id: string) => void;
}

/** Cartão de uma leitura dentro da coleção. */
export const CollectionReadingCard: React.FC<CollectionReadingCardProps> = ({
  reading,
  setSelectedTextId,
  preview,
  progress,
  masteredCount,
  totalLines,
  handleOpenEditReading,
  handleDeleteReading,
}) => {
  return (
    <div
      className="bg-card border border-border rounded-2xl p-4 hover:border-primary/30 transition-all duration-200 cursor-pointer group shadow-sm"
      onClick={() => setSelectedTextId(reading.id)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            {reading.category === 'movie' ? (
              <span title="Filme" className="inline-flex"><Film size={14} className="text-cyan-400 flex-shrink-0 animate-fadeIn" /></span>
            ) : reading.category === 'series' ? (
              <span title="Seriado" className="inline-flex"><Tv size={14} className="text-violet-400 flex-shrink-0 animate-fadeIn" /></span>
            ) : reading.category === 'music' ? (
              <span title="Música" className="inline-flex"><Music size={14} className="text-pink-400 flex-shrink-0 animate-fadeIn" /></span>
            ) : (
              <FileText size={14} className="text-primary flex-shrink-0" />
            )}
            <h3 className="text-sm font-bold text-foreground truncate group-hover:text-primary transition-colors">
              {reading.title}
            </h3>
            {reading.theme && (
              <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20 text-[9px] font-bold">
                #{reading.theme}
              </span>
            )}
            {reading.cefrLevel && (
              <span className={`text-[8.5px] font-extrabold uppercase px-1.5 py-0.5 rounded border leading-none shrink-0 ${
                reading.cefrLevel === 'A1' || reading.cefrLevel === 'A2'
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-extrabold'
                  : reading.cefrLevel === 'B1' || reading.cefrLevel === 'B2'
                    ? 'bg-primary/10 border-primary/25 text-primary font-extrabold'
                    : 'bg-violet-500/10 border-violet-500/25 text-violet-600 dark:text-violet-400 font-extrabold'
              }`}>
                {reading.cefrLevel}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground line-clamp-1 leading-relaxed">
            {preview}...
          </p>
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold text-muted-foreground">
              {new Date(reading.createdAt).toLocaleDateString('pt-BR')}
            </span>
            <div className="flex items-center gap-1.5">
              <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="text-[10px] font-black text-muted-foreground">
                {masteredCount}/{totalLines}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={(e) => handleOpenEditReading(e, reading)}
            className="p-2 rounded-xl hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors cursor-pointer border border-border bg-card shadow-sm"
            title="Editar texto"
          >
            <Pencil size={13} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleDeleteReading(reading.id); }}
            className="p-2 rounded-xl hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer border border-border bg-card shadow-sm"
            title="Excluir texto"
          >
            <Trash2 size={13} />
          </button>
          <div className="p-2 rounded-xl text-muted-foreground group-hover:text-primary transition-colors">
            <ChevronRight size={16} />
          </div>
        </div>
      </div>
    </div>
  );
};
