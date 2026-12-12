import type React from 'react';
import { Music } from 'lucide-react';
import type { LyricsSearchResult } from '../../utils/lyricsProvider';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';
import { Button } from '../ui/button';

interface LyricsSearchDialogProps {
  isLyricsSearchOpen: boolean;
  setIsLyricsSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  lyricsQuery: string;
  setLyricsQuery: React.Dispatch<React.SetStateAction<string>>;
  handleSearchLyrics: () => Promise<void>;
  isSearchingLyrics: boolean;
  lyricsSearchError: string;
  lyricsResults: LyricsSearchResult[];
  handleApplyLyricsResult: (result: LyricsSearchResult) => Promise<void>;
  formatTime: (seconds: number) => string;
  duration: number;
  hasSearchedLyrics: boolean;
}

/** Busca de letra sincronizada (LRCLIB). */
export const LyricsSearchDialog: React.FC<LyricsSearchDialogProps> = ({
  isLyricsSearchOpen,
  setIsLyricsSearchOpen,
  lyricsQuery,
  setLyricsQuery,
  handleSearchLyrics,
  isSearchingLyrics,
  lyricsSearchError,
  lyricsResults,
  handleApplyLyricsResult,
  formatTime,
  duration,
  hasSearchedLyrics,
}) => {
  return (
    <Dialog open={isLyricsSearchOpen} onOpenChange={setIsLyricsSearchOpen}>
      <DialogContent className="sm:max-w-[560px] bg-card border border-border text-foreground p-6 rounded-2xl shadow-2xl flex flex-col justify-start text-left space-y-4">
        <DialogHeader className="space-y-2">
          <DialogTitle className="text-base font-black tracking-tight text-foreground flex items-center gap-2">
            <div className="p-1.5 bg-emerald-500/10 text-emerald-500 rounded-lg">
              <Music size={16} />
            </div>
            <span>Buscar Letra Sincronizada</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground leading-normal font-semibold text-left">
            Busque por nome da música e artista. Resultados marcados como sincronizados já vêm com as marcações de tempo prontas.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={lyricsQuery}
            onChange={(e) => setLyricsQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSearchLyrics();
              }
            }}
            placeholder="Ex: Yellow Coldplay"
            className="flex-1 bg-background border border-border text-foreground px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-emerald-500/50"
          />
          <Button
            onClick={handleSearchLyrics}
            disabled={isSearchingLyrics}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs h-9 px-4 rounded-xl cursor-pointer disabled:opacity-50"
          >
            {isSearchingLyrics ? 'Buscando...' : 'Buscar'}
          </Button>
        </div>

        {lyricsSearchError && (
          <p className="text-[10px] font-bold text-destructive bg-destructive/10 border border-destructive/20 px-3 py-2 rounded-xl">
            {lyricsSearchError}
          </p>
        )}

        <div className="max-h-[320px] overflow-y-auto space-y-2 -mx-1 px-1">
          {lyricsResults.map(result => {
            const isSynced = !!result.syncedLyrics;
            return (
              <button
                key={result.id}
                type="button"
                onClick={() => handleApplyLyricsResult(result)}
                disabled={!result.syncedLyrics && !result.plainLyrics}
                className="w-full text-left bg-muted/30 hover:bg-muted/60 border border-border/40 rounded-xl p-3 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-foreground truncate">{result.trackName}</p>
                    <p className="text-[10px] font-semibold text-muted-foreground truncate">
                      {result.artistName}{result.albumName ? ` · ${result.albumName}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[8px] font-black uppercase tracking-wider px-2 py-1 rounded-lg ${
                      isSynced
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {isSynced ? 'Sincronizada' : 'Sem tempo'}
                  </span>
                </div>
                {result.duration !== undefined && (
                  <p className="text-[9px] font-semibold text-muted-foreground mt-1">
                    Duração catalogada: {formatTime(result.duration)}
                    {duration > 0 && ` · desta faixa: ${formatTime(duration)}`}
                  </p>
                )}
              </button>
            );
          })}

          {hasSearchedLyrics && !isSearchingLyrics && lyricsResults.length === 0 && !lyricsSearchError && (
            <p className="text-[10px] font-semibold text-muted-foreground text-center py-6">
              Nenhuma letra encontrada. Tente outra grafia, ou use a transcrição por IA.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
