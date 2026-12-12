import type React from 'react';
import { Settings2, Upload, Download } from 'lucide-react';
import type { TranscriptionLine } from '../../types';
import { Button } from '../ui/button';

interface ManualLyricsSourceProps {
  handleStartManualSync: () => void;
  handleImportLRC: (e: React.ChangeEvent<HTMLInputElement, Element>) => void;
  tempLines: TranscriptionLine[];
  handleExportLRC: () => void;
}

/** Fonte manual da letra: digitar, sincronizar ou importar LRC. */
export const ManualLyricsSource: React.FC<ManualLyricsSourceProps> = ({
  handleStartManualSync,
  handleImportLRC,
  tempLines,
  handleExportLRC,
}) => {
  return (
    <div className="bg-muted/30 border border-border/30 rounded-2xl p-4 flex flex-col justify-between space-y-3 animate-fadeIn">
      <div className="space-y-1">
        <h4 className="text-[10px] font-black text-foreground uppercase tracking-widest flex items-center gap-1.5">
          <Settings2 size={11} className="text-primary" />
          Sincronização Manual & LRC
        </h4>
        <p className="text-[9px] text-muted-foreground leading-normal font-semibold">
          Alinhe os tempos da letra em tempo real enquanto ouve a música, ou faça a importação/exportação de arquivos LRC externos.
        </p>
      </div>

      <div className="space-y-2">
        <Button
          onClick={handleStartManualSync}
          className="w-full bg-primary hover:bg-primary/95 text-primary-foreground font-extrabold text-xs h-10 rounded-xl shadow-md shadow-primary/10 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
        >
          <Settings2 size={13} />
          Iniciar Sincronia Manual
        </Button>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="file"
              accept=".lrc"
              onChange={handleImportLRC}
              id="lrc-import-input"
              className="hidden"
            />
            <Button
              onClick={() => document.getElementById('lrc-import-input')?.click()}
              variant="outline"
              className="w-full border-border/60 hover:bg-muted text-foreground font-bold text-xs h-10 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload size={13} />
              Importar LRC
            </Button>
          </div>

          {tempLines.length > 0 && (
            <Button
              onClick={handleExportLRC}
              variant="outline"
              className="flex-1 border-border/60 hover:bg-muted text-foreground font-bold text-xs h-10 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download size={13} />
              Exportar LRC
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
