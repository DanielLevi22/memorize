import type React from 'react';
import { Upload, Loader2, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { GeminiModelSelect } from '../GeminiModelSelect';
import { Button } from '../ui/button';
import type { TextResource } from '../../types';

interface AppendBlockDialogProps {
  isAppendBlockModalOpen: boolean;
  closeAppendBlockModal: () => void;
  selectedText: TextResource;
  appendBlockOriginalText: string;
  setAppendBlockOriginalText: React.Dispatch<React.SetStateAction<string>>;
  appendBlockIsProcessing: boolean;
  appendBlockMode: "manual" | "gemini" | "mymemory";
  appendBlockTranslatedText: string;
  setAppendBlockTranslatedText: React.Dispatch<React.SetStateAction<string>>;
  appendBlockIsPdfLoading: boolean;
  appendBlockPdfBlob: Blob | null;
  handleAppendBlockPdfUpload: (file: File) => Promise<void>;
  setAppendBlockMode: React.Dispatch<React.SetStateAction<"manual" | "gemini" | "mymemory">>;
  aiProvider: "gemini" | "ollama";
  geminiApiKey: string;
  setAiProvider: (provider: "gemini" | "ollama") => void;
  appendBlockErrorMsg: string;
  handleAppendBlockProcess: () => Promise<void>;
}

/** Importa e anexa um bloco de frases (PDF ou texto). */
export const AppendBlockDialog: React.FC<AppendBlockDialogProps> = ({
  isAppendBlockModalOpen,
  closeAppendBlockModal,
  selectedText,
  appendBlockOriginalText,
  setAppendBlockOriginalText,
  appendBlockIsProcessing,
  appendBlockMode,
  appendBlockTranslatedText,
  setAppendBlockTranslatedText,
  appendBlockIsPdfLoading,
  appendBlockPdfBlob,
  handleAppendBlockPdfUpload,
  setAppendBlockMode,
  aiProvider,
  geminiApiKey,
  setAiProvider,
  appendBlockErrorMsg,
  handleAppendBlockProcess,
}) => {
  return (
    <Dialog open={isAppendBlockModalOpen} onOpenChange={(open) => !open && closeAppendBlockModal()}>

      <DialogContent className="bg-card border-border sm:max-w-5xl w-full max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground font-black">
            <Upload className="text-primary" size={18} />
            Importar e Anexar Frases (PDF / Texto)
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <span className="text-[11px] font-semibold text-muted-foreground block leading-relaxed">
            As frases extraídas abaixo serão anexadas ao final do texto atual: <strong className="text-foreground">{selectedText.title}</strong>.
          </span>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Column: Texto Original e Tradução */}
            <div className="space-y-4 flex flex-col">
              {/* Texto Original */}
              <div className="space-y-1.5 flex-1 flex flex-col">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Texto Original (Idioma de estudo)
                </label>
                <textarea
                  placeholder="Cole aqui o texto em inglês, espanhol, etc..."
                  className="w-full bg-muted border border-border text-foreground p-3.5 rounded-xl text-xs outline-none focus:border-primary/50 flex-1 min-h-[150px] resize-y font-mono leading-relaxed transition-colors"
                  value={appendBlockOriginalText}
                  onChange={(e) => setAppendBlockOriginalText(e.target.value)}
                  disabled={appendBlockIsProcessing}
                />
              </div>

              {/* Tradução */}
              <div className="space-y-1.5 flex-1 flex flex-col">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    Tradução (Seu idioma nativo)
                  </label>
                  {appendBlockMode !== 'manual' && (
                    <span className="text-[10px] font-bold text-violet-500 bg-violet-500/10 px-2 py-0.5 rounded-full border border-violet-500/20 animate-fadeIn">
                      {appendBlockMode === 'gemini' ? 'Preenchida pela IA ✨' : 'Traduzido gratuitamente 🌐'}
                    </span>
                  )}
                </div>
                <textarea
                  placeholder="Cole aqui a tradução (ou deixe vazio se usar IA/MyMemory)..."
                  className="w-full bg-muted border border-border text-foreground p-3.5 rounded-xl text-xs outline-none focus:border-primary/50 flex-1 min-h-[150px] resize-y font-mono leading-relaxed transition-colors disabled:opacity-50"
                  value={appendBlockTranslatedText}
                  onChange={(e) => setAppendBlockTranslatedText(e.target.value)}
                  disabled={appendBlockIsProcessing || appendBlockMode !== 'manual'}
                />
              </div>
            </div>

            {/* Right Column: PDF e Métodos */}
            <div className="space-y-6 flex flex-col">
              {/* PDF Dropzone */}
              <div className="space-y-1.5">
                <div className="relative flex items-center justify-center py-1 mb-2">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-border/60" />
                  </div>
                  <span className="relative bg-card px-4 text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                    Extraia de um PDF
                  </span>
                </div>

                <div
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all duration-200 ${
                    appendBlockIsPdfLoading
                      ? 'border-primary/50 bg-primary/5'
                      : 'border-border/60 hover:border-primary/40 hover:bg-muted/30'
                  }`}
                  onClick={() => !appendBlockIsPdfLoading && !appendBlockIsProcessing && document.getElementById('append-pdf-file-input')?.click()}
                >
                  {appendBlockIsPdfLoading ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 size={24} className="text-primary animate-spin" />
                      <span className="text-xs font-bold text-primary">Extraindo texto do PDF...</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5">
                      <Upload size={24} className="text-muted-foreground" />
                      <span className="text-xs font-semibold text-muted-foreground">
                        {appendBlockPdfBlob ? `PDF Selecionado: ${(appendBlockPdfBlob as File).name}` : 'Arraste um PDF aqui ou clique para selecionar'}
                      </span>
                      <span className="text-[9px] text-muted-foreground/60">
                        O texto extraído preencherá o campo "Texto Original"
                      </span>
                    </div>
                  )}
                  <input
                    id="append-pdf-file-input"
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleAppendBlockPdfUpload(file);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {/* Método de Processamento / Tradução */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Método de Tradução e Segmentação
                </label>
                <div className="grid grid-cols-1 gap-2.5">
                  {/* Gemini Option */}
                  <div className="flex flex-col gap-2">
                    <label className={`flex items-start gap-3 p-3 border rounded-xl cursor-pointer transition-all duration-200 ${
                      appendBlockMode === 'gemini'
                        ? 'border-violet-500 bg-violet-500/5 dark:bg-violet-500/10'
                        : 'border-border/60 hover:bg-muted/30'
                    }`}>
                      <input
                        type="radio"
                        name="appendBlockMode"
                        value="gemini"
                        checked={appendBlockMode === 'gemini'}
                        onChange={() => setAppendBlockMode('gemini')}
                        disabled={appendBlockIsProcessing || !(aiProvider === 'ollama' || !!geminiApiKey.trim())}
                        className="mt-1.5 w-4 h-4 text-violet-600 border-zinc-300 dark:border-zinc-700 bg-background focus:ring-violet-500 cursor-pointer"
                      />
                      <div className="flex flex-col gap-0.5 w-full">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Sparkles size={12} className="text-violet-500" />
                          Segmentação e Tradução por IA
                        </span>
                        {!(aiProvider === 'ollama' || !!geminiApiKey.trim()) ? (
                          <span className="text-[9px] text-destructive font-semibold">
                            Requer IA configurada nas Configurações (Permite destacar palavras-chave)
                          </span>
                        ) : (
                          <span className="text-[9px] text-muted-foreground">
                            A IA segmenta por frases de forma contextualizada, traduz e destaca palavras difíceis
                          </span>
                        )}
                      </div>
                    </label>

                    {appendBlockMode === 'gemini' && (aiProvider === 'ollama' || !!geminiApiKey.trim()) && (
                      <div className="pl-7 pr-3 py-1 flex items-center justify-between gap-3 animate-fadeIn">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                          Provedor de IA:
                        </span>
                        <select
                          value={aiProvider}
                          onChange={(e) => setAiProvider(e.target.value as 'gemini' | 'ollama')}
                          disabled={appendBlockIsProcessing}
                          className="bg-background border border-border text-foreground px-3 py-1.5 rounded-xl text-xs font-bold outline-none focus:border-violet-500/50 cursor-pointer w-auto"
                        >
                          <option value="gemini">Gemini (Nuvem)</option>
                          <option value="ollama">Ollama (Local / Llama)</option>
                        </select>
                      </div>
                    )}
                    {appendBlockMode === 'gemini' && aiProvider === 'gemini' && !!geminiApiKey.trim() && (
                      <div className="pl-7 pr-3 py-1 flex items-center justify-between gap-3 animate-fadeIn">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                          Modelo do Gemini:
                        </span>
                        <GeminiModelSelect
                          disabled={appendBlockIsProcessing}
                          className="bg-background border border-border text-foreground px-3 py-1.5 rounded-xl text-xs font-bold outline-none focus:border-violet-500/50 cursor-pointer min-w-0 max-w-[60%]"
                        />
                      </div>
                    )}
                  </div>

                  {/* MyMemory Option */}
                  <label className={`flex items-start gap-3 p-3 border rounded-xl cursor-pointer transition-all duration-200 ${
                    appendBlockMode === 'mymemory'
                      ? 'border-primary bg-primary/5'
                      : 'border-border/60 hover:bg-muted/30'
                  }`}>
                    <input
                      type="radio"
                      name="appendBlockMode"
                      value="mymemory"
                      checked={appendBlockMode === 'mymemory'}
                      onChange={() => setAppendBlockMode('mymemory')}
                      disabled={appendBlockIsProcessing}
                      className="mt-1.5 w-4 h-4 text-primary border-zinc-300 dark:border-zinc-700 bg-background focus:ring-primary cursor-pointer"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Upload size={12} className="text-primary" />
                        Tradução Automática Gratuita (MyMemory API)
                      </span>
                      <span className="text-[9px] text-muted-foreground">
                        Gratuito, sem necessidade de chave de API. Divide o texto em frases e traduz de forma independente
                      </span>
                    </div>
                  </label>

                  {/* Manual Option */}
                  <label className={`flex items-start gap-3 p-3 border rounded-xl cursor-pointer transition-all duration-200 ${
                    appendBlockMode === 'manual'
                      ? 'border-border bg-muted/40'
                      : 'border-border/60 hover:bg-muted/30'
                  }`}>
                    <input
                      type="radio"
                      name="appendBlockMode"
                      value="manual"
                      checked={appendBlockMode === 'manual'}
                      onChange={() => setAppendBlockMode('manual')}
                      disabled={appendBlockIsProcessing}
                      className="mt-1.5 w-4 h-4 text-zinc-500 border-zinc-300 dark:border-zinc-700 bg-background focus:ring-zinc-400 cursor-pointer"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold text-foreground">
                        Manual (Segmentar por linha original ↔ tradução)
                      </span>
                      <span className="text-[9px] text-muted-foreground">
                        Crie cartões alinhando as linhas digitadas no campo original com as linhas do campo de tradução
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Error */}
          {appendBlockErrorMsg && (
            <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold p-3 rounded-xl">
              ❌ {appendBlockErrorMsg}
            </div>
          )}

        </div>

        <DialogFooter className="flex justify-end gap-3 pt-4 border-t border-border/40 mt-4">
          <Button
            variant="outline"
            onClick={closeAppendBlockModal}
            disabled={appendBlockIsProcessing}
            className="rounded-xl font-bold text-xs"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleAppendBlockProcess}
            disabled={appendBlockIsProcessing || !appendBlockOriginalText.trim()}
            className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold text-xs gap-1.5"
          >
            {appendBlockIsProcessing ? (
              <><Loader2 size={14} className="animate-spin" /> Processando...</>
            ) : (
              'Processar e Anexar'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
