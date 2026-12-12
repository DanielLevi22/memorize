import type React from 'react';
import { FileText, ChevronRight } from 'lucide-react';
import type { TextResource, TextLine } from '../../types';

interface SearchResultsProps {
  searchResults: { reading: TextResource; line: TextLine; lineIdx: number; }[];
  searchQuery: string;
  setSelectedTextId: React.Dispatch<React.SetStateAction<string | null>>;
  highlightMatch: (text: string, query: string) => React.ReactNode;
}

/** Frases encontradas na pesquisa em todas as leituras. */
export const SearchResults: React.FC<SearchResultsProps> = ({
  searchResults,
  searchQuery,
  setSelectedTextId,
  highlightMatch,
}) => {
  return (
    <div className="space-y-2 animate-fadeIn">
      <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
        {searchResults.length} resultado{searchResults.length !== 1 ? 's' : ''} para "{searchQuery}"
      </span>
      {searchResults.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-2 shadow-sm">
          <p className="text-sm font-bold text-foreground">Nenhum resultado encontrado</p>
          <p className="text-xs text-muted-foreground">Tente buscar por palavras diferentes</p>
        </div>
      ) : (
        <div className="space-y-2">
          {searchResults.map(({ reading, line, lineIdx }) => (
            <div
              key={`${reading.id}-${lineIdx}`}
              className="bg-card border border-border rounded-2xl p-4 hover:border-primary/30 transition-all cursor-pointer group shadow-sm"
              onClick={() => setSelectedTextId(reading.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <FileText size={12} className="text-primary flex-shrink-0" />
                    <span className="text-[10px] font-black text-primary uppercase tracking-wider truncate">
                      {reading.title}
                    </span>
                    {reading.cefrLevel && (
                      <span className={`text-[7.5px] font-black uppercase px-1.2 py-0.2 rounded border leading-none shrink-0 ${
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
                  <p className="text-sm font-semibold text-foreground leading-relaxed">
                    {highlightMatch(line.original, searchQuery)}
                  </p>
                  {line.translated && (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {highlightMatch(line.translated, searchQuery)}
                    </p>
                  )}
                </div>
                <ChevronRight size={16} className="flex-shrink-0 text-muted-foreground group-hover:text-primary transition-colors mt-1" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
