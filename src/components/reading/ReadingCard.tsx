import type React from 'react';
import { Film, Music, Tv, FileText, Pencil, Trash2 } from 'lucide-react';
import type { TextResource } from '../../types';

interface ReadingCardProps {
  reading: TextResource;
  setSelectedTextId: React.Dispatch<React.SetStateAction<string | null>>;
  preview: string;
  handleOpenEditReading: (e: React.MouseEvent<Element, MouseEvent>, reading: TextResource) => void;
  handleDeleteReading: (id: string) => void;
  masteredCount: number;
  totalLines: number;
  progress: number;
}

/** Cartão de uma leitura na lista filtrada por nível. */
export const ReadingCard: React.FC<ReadingCardProps> = ({
  reading,
  setSelectedTextId,
  preview,
  handleOpenEditReading,
  handleDeleteReading,
  masteredCount,
  totalLines,
  progress,
}) => {
  return (
    <div
      className="bg-card border border-border rounded-2xl p-4 hover:border-primary/30 transition-all duration-200 cursor-pointer group shadow-sm flex flex-col justify-between"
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
            <h4 className="text-sm font-bold text-foreground truncate group-hover:text-primary transition-colors">
              {reading.title}
            </h4>
            {reading.theme && (
              <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20 text-[9px] font-bold">
                #{reading.theme}
              </span>
            )}
            <span className="text-[8.5px] font-extrabold uppercase px-1.5 py-0.5 rounded border leading-none shrink-0 bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400">
              {reading.cefrLevel}
            </span>
          </div>
          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
            {preview}...
          </p>
        </div>
        
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
          <button
            onClick={(e) => handleOpenEditReading(e, reading)}
            className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors cursor-pointer border border-border bg-card shadow-sm"
            title="Editar texto"
          >
            <Pencil size={12} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleDeleteReading(reading.id); }}
            className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer border border-border bg-card shadow-sm"
            title="Excluir texto"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-2 border-t border-border/20 pt-3">
        <div className="flex items-center justify-between text-[10px] font-black text-muted-foreground">
          <span>{new Date(reading.createdAt).toLocaleDateString('pt-BR')}</span>
          <span>{masteredCount}/{totalLines} frases ({progress}%)</span>
        </div>
        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
