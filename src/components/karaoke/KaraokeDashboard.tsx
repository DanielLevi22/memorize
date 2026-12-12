import type React from 'react';
import { Mic, Headphones, Play, ChevronRight } from 'lucide-react';
import type { AudioTrack, Playlist } from '../../types';
import { Button } from '../ui/button';
import { Card as ShadcnCard } from '../ui/card';

interface KaraokeDashboardProps {
  setActiveTab: (tab: "dashboard" | "stats" | "cards" | "profile" | "settings" | "history" | "reading" | "guide" | "conversation" | "playlist" | "cefr" | "exams" | "karaoke" | "library") => void;
  allTracks: AudioTrack[];
  playlists: Playlist[];
  playlistCoverUrls: Record<string, string>;
  getGradientFromTitle: (title: string) => string;
  handleOpenTranscription: (track: AudioTrack) => Promise<void>;
  setIsEditingLyrics: React.Dispatch<React.SetStateAction<boolean>>;
  handlePlayTrack: (track: AudioTrack) => void;
}

/** Lista de playlists e faixas para cantar. */
export const KaraokeDashboard: React.FC<KaraokeDashboardProps> = ({
  setActiveTab,
  allTracks,
  playlists,
  playlistCoverUrls,
  getGradientFromTitle,
  handleOpenTranscription,
  setIsEditingLyrics,
  handlePlayTrack,
}) => {
  return (
    <div className="space-y-6 w-full animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/40 shrink-0">
        <div className="space-y-1">
          <h2 className="text-2xl md:text-3xl font-black tracking-tight text-foreground flex items-center gap-2.5">
            <div className="p-2 bg-primary/10 rounded-xl text-primary shadow-sm shadow-primary/5">
              <Mic size={24} className="animate-pulse" />
            </div> 
            Estúdio de Karaokê e Cantar
          </h2>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed max-w-2xl">
            Escolha uma música para cantar, praticar a escuta ou sincronizar suas letras em tempo real no estúdio de karaokê.
          </p>
        </div>

        <Button
          onClick={() => setActiveTab('playlist')}
          className="bg-primary hover:bg-primary/95 text-primary-foreground font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 h-10 px-4 shadow-lg shadow-primary/10 cursor-pointer transition-all duration-200 active:scale-95 shrink-0"
        >
          Adicionar / Transcrever Música
        </Button>
      </div>

      {allTracks.length === 0 ? (
        <ShadcnCard className="bg-card/40 backdrop-blur-md border border-border/50 p-12 rounded-3xl flex flex-col items-center justify-center text-center space-y-4 shadow-xl">
          <div className="p-4 bg-muted/40 rounded-full border border-border/30 shadow-inner">
            <Headphones size={36} className="text-muted-foreground/60 animate-bounce" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-foreground">Nenhuma música cadastrada</p>
            <p className="text-xs text-muted-foreground max-w-sm leading-normal">
              Faça upload de arquivos de áudio no gerenciador de playlists para começar a sincronizar as letras ou cantar.
            </p>
          </div>
          <Button
            onClick={() => setActiveTab('playlist')}
            size="sm"
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold h-9 px-4 rounded-xl cursor-pointer"
          >
            Ir para Playlists
          </Button>
        </ShadcnCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {playlists.map(playlist => {
            const playlistTracks = allTracks.filter(t => t.playlistId === playlist.id);
            if (playlistTracks.length === 0) return null;
            const coverSrc = playlistCoverUrls[playlist.id];

            return (
              <ShadcnCard key={playlist.id} className="bg-card/40 backdrop-blur-md border border-border/50 p-4 rounded-2xl shadow-lg flex flex-col justify-between">
                <div className="flex items-center gap-3 pb-3 border-b border-border/30">
                  {coverSrc ? (
                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-border/40 shrink-0 shadow-sm">
                      <img src={coverSrc} alt={playlist.name} className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className={`w-12 h-12 rounded-lg bg-gradient-to-br flex items-center justify-center text-[10px] text-zinc-50 font-black shrink-0 ${getGradientFromTitle(playlist.name)}`}>
                      {playlist.name.substring(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h4 className="text-sm font-black text-foreground truncate">{playlist.name}</h4>
                    <p className="text-[10px] text-muted-foreground font-bold truncate leading-relaxed">
                      {playlistTracks.length} faixas disponíveis
                    </p>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 flex-1 max-h-[190px] overflow-y-auto no-scrollbar pr-1">
                  {playlistTracks.map(track => {
                    const hasTranscription = !!track.textId || (!!track.transcriptionLines && track.transcriptionLines.length > 0);
                    return (
                      <div
                        key={track.id}
                        onClick={() => {
                          if (!hasTranscription) {
                            handleOpenTranscription(track);
                          } else {
                            setIsEditingLyrics(false);
                            handlePlayTrack(track);
                          }
                        }}
                        className="flex items-center justify-between p-2 rounded-xl hover:bg-muted/40 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/10 group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                            <Play size={12} className="fill-current ml-0.5" />
                          </div>
                          <span className="text-xs font-bold text-foreground group-hover:text-primary truncate transition-colors">
                            {track.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 pl-1">
                          {!hasTranscription && (
                            <span className="text-[8px] font-black text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/15" title="Sem letras prontas">
                              Sem letra 📝
                            </span>
                          )}
                          {track.instrumentalFile && (
                            <span className="text-[8px] font-black text-violet-500 bg-violet-500/10 px-1 py-0.5 rounded border border-violet-500/15" title="Instrumental sem voz pronto">
                              ✦ IA
                            </span>
                          )}
                          <ChevronRight size={12} className="text-muted-foreground/30" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ShadcnCard>
            );
          })}
        </div>
      )}
    </div>
  );
};
