import type React from 'react';
import { Button } from '../ui/button';

interface AppendSentenceFormProps {
  appendOriginal: string;
  setAppendOriginal: React.Dispatch<React.SetStateAction<string>>;
  appendTranslated: string;
  setAppendTranslated: React.Dispatch<React.SetStateAction<string>>;
  handleAppendSentence: () => Promise<void>;
  setIsAppending: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Formulário para anexar uma frase ao fim da leitura. */
export const AppendSentenceForm: React.FC<AppendSentenceFormProps> = ({
  appendOriginal,
  setAppendOriginal,
  appendTranslated,
  setAppendTranslated,
  handleAppendSentence,
  setIsAppending,
}) => {
  return (
    <div className="bg-card border border-border border-dashed rounded-2xl p-4 space-y-3 animate-fadeIn mt-3">
      <span className="text-[10px] font-black uppercase text-primary tracking-wider">Adicionar Nova Frase</span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="text"
          placeholder="Frase original..."
          className="w-full bg-muted border border-border text-foreground px-3 py-2 rounded-xl text-xs outline-none focus:border-primary/50 font-semibold"
          value={appendOriginal}
          onChange={(e) => setAppendOriginal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              (e.currentTarget.parentElement?.querySelector('input[placeholder="Tradução..."]') as HTMLInputElement | null)?.focus();
            }
          }}
        />
        <input
          type="text"
          placeholder="Tradução..."
          className="w-full bg-muted border border-border text-foreground px-3 py-2 rounded-xl text-xs outline-none focus:border-primary/50 font-semibold"
          value={appendTranslated}
          onChange={(e) => setAppendTranslated(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAppendSentence();
            }
          }}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={() => {
            setIsAppending(false);
            setAppendOriginal('');
            setAppendTranslated('');
          }}
          className="text-[10px] font-bold rounded-lg cursor-pointer h-8"
        >
          Cancelar
        </Button>
        <Button
          onClick={handleAppendSentence}
          disabled={!appendOriginal.trim()}
          className="bg-primary hover:bg-primary/90 text-primary-foreground text-[10px] font-bold rounded-lg cursor-pointer h-8"
        >
          Adicionar
        </Button>
      </div>
    </div>
  );
};
