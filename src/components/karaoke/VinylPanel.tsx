import type React from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { AudioTrack } from '../../types';
import { Card as ShadcnCard } from '../ui/card';

interface VinylPanelProps {
  playCount: number;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  isPlaying: boolean;
  playlistCoverUrls: Record<string, string>;
  activeTrack: AudioTrack;
  getGradientFromTitle: (title: string) => string;
  lineScores: Record<number, number>;
}

/** Coluna do disco de vinil com o visualizador. */
export const VinylPanel: React.FC<VinylPanelProps> = ({
  playCount,
  canvasRef,
  isPlaying,
  playlistCoverUrls,
  activeTrack,
  getGradientFromTitle,
  lineScores,
}) => {
  return (
    <div className="hidden lg:flex lg:col-span-1 flex-col items-center justify-center relative">
      <ShadcnCard className="bg-card/40 backdrop-blur-md border border-border/50 p-6 rounded-3xl shadow-xl flex flex-col items-center justify-between w-full h-full lg:h-[calc(100vh-180px)] lg:max-h-[calc(100vh-180px)] min-h-[400px] relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-transparent to-transparent pointer-events-none" />

        {/* Cabeçalho */}
        <div className="flex items-center justify-between w-full border-b border-border/40 pb-2.5 z-10 shrink-0">
          <h3 className="text-xs font-black text-muted-foreground uppercase tracking-widest">
            Karaokê Player
          </h3>
          {playCount > 1 && (
            <span className="text-[8px] font-bold uppercase tracking-wider text-amber-500 bg-amber-500/15 border border-amber-500/25 px-1.5 py-0.5 rounded-lg animate-pulse shrink-0">
              Repetindo {playCount}x
            </span>
          )}
        </div>

        {/* Disco de vinil giratório com visualizador */}
        <div className="flex items-center justify-center relative w-full h-56 my-3 shrink-0">
          {/* Canvas para animação de frequências de áudio */}
          <canvas
            ref={canvasRef}
            width="220"
            height="220"
            className="absolute inset-0 m-auto pointer-events-none z-10"
          />

          {/* Disco em si */}
          <div className={`w-36 h-36 rounded-full bg-zinc-950 shadow-2xl flex items-center justify-center border-4 border-zinc-800 transition-all duration-300 select-none relative ${
            isPlaying ? 'animate-spin-slow shadow-primary/20 ring-4 ring-primary/5' : 'scale-95 border-zinc-900 shadow-none'
          }`}>
            <div className="absolute inset-2 rounded-full border border-zinc-700/40 pointer-events-none" />
            <div className="absolute inset-4 rounded-full border border-zinc-700/30 pointer-events-none" />
            <div className="absolute inset-7 rounded-full border border-zinc-700/20 pointer-events-none" />
            
            {/* Imagem de Capa do Álbum no Centro */}
            {(() => {
              const coverSrc = playlistCoverUrls[activeTrack.playlistId];
              return coverSrc ? (
                <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-primary shadow-lg relative shrink-0">
                  <img src={coverSrc} alt="capa" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 m-auto w-2 h-2 rounded-full bg-zinc-950 border border-primary/45" />
                </div>
              ) : (
                <div className={`w-12 h-12 rounded-full border-2 border-primary bg-gradient-to-br flex items-center justify-center text-[7px] text-zinc-50 font-black relative shrink-0 ${getGradientFromTitle(activeTrack.title)}`}>
                  {activeTrack.title.substring(0, 2).toUpperCase()}
                  <div className="absolute inset-0 m-auto w-2.5 h-2.5 rounded-full bg-zinc-950 border border-primary/40" />
                </div>
              );
            })()}
          </div>
        </div>

        {/* Nome da Faixa */}
        <div className="space-y-1 w-full px-2 text-center shrink-0 z-10">
          <h4 className="font-extrabold text-sm text-foreground truncate px-1" title={activeTrack.title}>
            {activeTrack.title}
          </h4>
          <p className="text-[9px] text-muted-foreground font-semibold truncate px-1 leading-normal">
            {activeTrack.description || 'Tocando no Estúdio'}
          </p>
        </div>

        <div className="w-full h-px bg-border/40 my-1" />

        {/* Quick Status de Pontuação */}
        <div className="w-full text-left space-y-1.5 shrink-0 z-10 px-2 pb-1">
          <span className="text-[9px] font-black text-muted-foreground/80 flex items-center gap-1.5 uppercase tracking-widest">
            <CheckCircle2 size={10} /> Desempenho
          </span>
          <div className="bg-muted/40 p-2.5 rounded-xl border border-border/30 text-center flex flex-col justify-center space-y-0.5">
            {Object.keys(lineScores).length > 0 ? (
              <>
                <span className="text-base font-black text-primary animate-fadeIn">
                  {Math.round(Object.values(lineScores).reduce((a, b) => a + b, 0) / Object.keys(lineScores).length)}%
                </span>
                <span className="text-[8px] font-extrabold text-muted-foreground uppercase tracking-wider">
                  Média do Desafio
                </span>
              </>
            ) : (
              <span className="text-[10px] font-bold text-muted-foreground/60 italic py-1 leading-normal">
                Nenhuma pontuação registrada.
              </span>
            )}
          </div>
        </div>
      </ShadcnCard>
    </div>
  );
};
