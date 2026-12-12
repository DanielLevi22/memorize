import type React from 'react';
import { Check } from 'lucide-react';
import { Button } from '../ui/button';

interface LineEditorProps {
  idx: number;
  editLineOriginal: string;
  setEditLineOriginal: React.Dispatch<React.SetStateAction<string>>;
  editLineTranslated: string;
  setEditLineTranslated: React.Dispatch<React.SetStateAction<string>>;
  setEditingLineIdx: React.Dispatch<React.SetStateAction<number | null>>;
  handleSaveEditLine: () => Promise<void>;
}

/** Edição do original e da tradução de uma linha. */
export const LineEditor: React.FC<LineEditorProps> = ({
  idx,
  editLineOriginal,
  setEditLineOriginal,
  editLineTranslated,
  setEditLineTranslated,
  setEditingLineIdx,
  handleSaveEditLine,
}) => {
  return (
    <div
      className="bg-primary/5 border border-primary/30 rounded-2xl p-4 space-y-3 animate-fadeIn"
    >
      <span className="text-[10px] font-black uppercase text-primary tracking-wider">Editar frase #{idx + 1}</span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[9px] font-black uppercase text-muted-foreground tracking-wider">Original</label>
          <textarea
            className="w-full bg-muted border border-border text-foreground px-3 py-2 rounded-xl text-xs outline-none focus:border-primary/50 font-semibold resize-none min-h-[60px]"
            value={editLineOriginal}
            onChange={e => setEditLineOriginal(e.target.value)}
            autoFocus
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black uppercase text-muted-foreground tracking-wider">Tradução</label>
          <textarea
            className="w-full bg-muted border border-border text-foreground px-3 py-2 rounded-xl text-xs outline-none focus:border-primary/50 font-semibold resize-none min-h-[60px]"
            value={editLineTranslated}
            onChange={e => setEditLineTranslated(e.target.value)}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={() => setEditingLineIdx(null)}
          className="text-[10px] font-bold rounded-lg cursor-pointer h-8"
        >
          Cancelar
        </Button>
        <Button
          onClick={handleSaveEditLine}
          disabled={!editLineOriginal.trim()}
          className="bg-primary hover:bg-primary/90 text-primary-foreground text-[10px] font-bold rounded-lg cursor-pointer h-8"
        >
          <Check size={12} /> Salvar
        </Button>
      </div>
    </div>
  );
};
