import type React from 'react';
import { BookOpen, Check, Loader2 } from 'lucide-react';
import type { Deck, TextResource } from '../../types';
import type { DraftCard } from './types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../ui/select';
import { Button } from '../ui/button';

interface AddToDeckDialogProps {
  isAddToDeckOpen: boolean;
  setIsAddToDeckOpen: React.Dispatch<React.SetStateAction<boolean>>;
  addToDeckSuccess: string;
  addToDeckId: string;
  setAddToDeckId: React.Dispatch<React.SetStateAction<string>>;
  decks: Deck[];
  addToDeckNoteType: "basic" | "reversed" | "optional_reversed" | "typing" | "cloze" | "listening";
  setAddToDeckNoteType: React.Dispatch<React.SetStateAction<"basic" | "reversed" | "optional_reversed" | "typing" | "cloze" | "listening">>;
  selectedLineIdxs: Set<number>;
  selectedText: TextResource;
  setSelectedLineIdxs: React.Dispatch<React.SetStateAction<Set<number>>>;
  draftCards: Record<number, DraftCard>;
  handleToggleLineIdx: (idx: number) => void;
  setDraftCards: React.Dispatch<React.SetStateAction<Record<number, DraftCard>>>;
  isAddingToDeck: boolean;
  handleAddToDeck: () => Promise<void>;
}

/** Cria cartões a partir das linhas escolhidas. */
export const AddToDeckDialog: React.FC<AddToDeckDialogProps> = ({
  isAddToDeckOpen,
  setIsAddToDeckOpen,
  addToDeckSuccess,
  addToDeckId,
  setAddToDeckId,
  decks,
  addToDeckNoteType,
  setAddToDeckNoteType,
  selectedLineIdxs,
  selectedText,
  setSelectedLineIdxs,
  draftCards,
  handleToggleLineIdx,
  setDraftCards,
  isAddingToDeck,
  handleAddToDeck,
}) => {
  return (
    <Dialog open={isAddToDeckOpen} onOpenChange={(open) => !open && setIsAddToDeckOpen(false)}>

      <DialogContent className="bg-card border-border sm:max-w-4xl w-full flex flex-col max-h-[90vh] overflow-hidden p-0">
        <DialogHeader className="p-6 pb-4 border-b border-border/40">
          <DialogTitle className="flex items-center gap-2 text-foreground font-black">
            <BookOpen className="text-violet-500" size={18} />
            Adicionar Frases ao Baralho
          </DialogTitle>
        </DialogHeader>

        {addToDeckSuccess ? (
          <div className="py-12 flex flex-col items-center gap-3 text-center animate-fadeIn p-6">
            <div className="w-14 h-14 rounded-full bg-emerald-500/10 flex items-center justify-center">
              <Check size={28} className="text-emerald-500" />
            </div>
            <p className="text-sm font-bold text-foreground">{addToDeckSuccess}</p>
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Scrollable body content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 max-h-[60vh]">
              {/* Deck and Type selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    Baralho de destino
                  </label>
                  <Select value={addToDeckId} onValueChange={setAddToDeckId}>
                    <SelectTrigger className="w-full bg-muted border border-border text-foreground px-4 py-2.5 rounded-xl text-sm font-semibold h-11 focus:border-primary/50">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {decks.map(d => (
                        <SelectItem key={d.id} value={d.id} className="text-sm font-semibold cursor-pointer">
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    Modelo de Cartão
                  </label>
                  <Select value={addToDeckNoteType} onValueChange={(val: any) => setAddToDeckNoteType(val)}>
                    <SelectTrigger className="w-full bg-muted border border-border text-foreground px-4 py-2.5 rounded-xl text-sm font-semibold h-11 focus:border-primary/50">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="basic" className="text-sm font-semibold cursor-pointer">Básico</SelectItem>
                      <SelectItem value="reversed" className="text-sm font-semibold cursor-pointer">Básico + Reverso</SelectItem>
                      <SelectItem value="optional_reversed" className="text-sm font-semibold cursor-pointer">Básico (Invertido Opcional)</SelectItem>
                      <SelectItem value="typing" className="text-sm font-semibold cursor-pointer">Básico (Digite a Resposta)</SelectItem>
                      <SelectItem value="cloze" className="text-sm font-semibold cursor-pointer">Omissão de Palavras (Cloze)</SelectItem>
                      <SelectItem value="listening" className="text-sm font-semibold cursor-pointer">Prática de Audição (Listening)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground pt-1 leading-relaxed">
                    {addToDeckNoteType === 'basic' && "Cartão simples. Você vê a frente e tenta lembrar o verso."}
                    {addToDeckNoteType === 'reversed' && "Cria 2 cartões. Um normal (Frente ➔ Verso) e outro invertido (Verso ➔ Frente)."}
                    {addToDeckNoteType === 'optional_reversed' && "Cria um cartão normal, e permite criar um reverso apenas se preencher o 3º campo."}
                    {addToDeckNoteType === 'typing' && "Você vê a frente e precisa digitar exatamente o texto do verso."}
                    {addToDeckNoteType === 'cloze' && "Oculta partes do texto marcadas com {{c1::palavra}} para você adivinhar."}
                    {addToDeckNoteType === 'listening' && "Oculta o texto inicial, toca o áudio, e revela a resposta só após você responder."}
                  </p>
                </div>
              </div>

              {/* Select all / Deselect all */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-muted-foreground">
                  {selectedLineIdxs.size} de {selectedText?.lines.length} frases selecionadas
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setSelectedLineIdxs(new Set(selectedText?.lines.map((_, i) => i) || []))}
                    className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
                  >
                    Selecionar todas
                  </button>
                  <span className="text-muted-foreground/40">·</span>
                  <button
                    onClick={() => setSelectedLineIdxs(new Set())}
                    className="text-[10px] font-bold text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              {/* Lines list */}
              <div className="space-y-4">
                {selectedText?.lines.map((line, idx) => {
                  const isSelected = selectedLineIdxs.has(idx);
                  const draft = draftCards[idx];
                  if (!draft) return null;

                  return (
                    <div
                      key={idx}
                      className={`flex flex-col gap-3 p-4 rounded-xl border transition-all ${
                        isSelected
                          ? 'border-violet-500/40 bg-violet-500/5'
                          : 'border-border hover:border-border/80 hover:bg-muted/30 opacity-60'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-0.5 w-4 h-4 accent-violet-500 cursor-pointer flex-shrink-0"
                          checked={isSelected}
                          onChange={() => handleToggleLineIdx(idx)}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-foreground leading-relaxed break-words line-clamp-1">{line.original}</p>
                        </div>
                      </label>

                      {isSelected && (
                        <div className="pl-7 grid gap-3 md:grid-cols-2">
                          {/* Campo 0: Frente / Cloze */}
                          <div className="space-y-1 col-span-1 md:col-span-2">
                            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                              {addToDeckNoteType === 'cloze' ? 'Texto com Omissão (use {{c1::palavra}})' : 'Frente (Idioma de Estudo)'}
                            </label>
                            <textarea
                              className="w-full bg-background border border-border text-foreground px-3 py-2 rounded-lg text-xs outline-none focus:border-violet-500 resize-y min-h-[60px]"
                              value={draft.field0}
                              onChange={(e) => setDraftCards(prev => ({ ...prev, [idx]: { ...prev[idx], field0: e.target.value } }))}
                            />
                          </div>

                          {/* Campo 1: Verso / Extra */}
                          <div className={`space-y-1 ${addToDeckNoteType === 'optional_reversed' ? 'col-span-1' : 'col-span-1 md:col-span-2'}`}>
                            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                              {addToDeckNoteType === 'cloze' ? 'Texto Extra (Opcional)' : 'Verso (Tradução/Significado)'}
                            </label>
                            <textarea
                              className="w-full bg-background border border-border text-foreground px-3 py-2 rounded-lg text-xs outline-none focus:border-violet-500 resize-y min-h-[60px]"
                              value={draft.field1}
                              onChange={(e) => setDraftCards(prev => ({ ...prev, [idx]: { ...prev[idx], field1: e.target.value } }))}
                            />
                          </div>

                          {/* Campo 2: Gatilho Inverso (apenas optional_reversed) */}
                          {addToDeckNoteType === 'optional_reversed' && (
                            <div className="space-y-1 col-span-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                                Adicionar Reverso? (Digite "y" p/ criar)
                              </label>
                              <input
                                type="text"
                                className="w-full bg-background border border-border text-foreground px-3 py-2 rounded-lg text-xs outline-none focus:border-violet-500 h-[60px]"
                                value={draft.field2}
                                placeholder='Ex: "y"'
                                onChange={(e) => setDraftCards(prev => ({ ...prev, [idx]: { ...prev[idx], field2: e.target.value } }))}
                              />
                            </div>
                          )}

                          {/* Dica / Explicação Gramatical (Opcional) */}
                          <div className="space-y-1 col-span-1 md:col-span-2">
                            <label className="text-[10px] font-bold text-amber-500 uppercase tracking-wider">
                              Dica / Explicação Gramatical (Verso)
                            </label>
                            <textarea
                              className="w-full bg-background border border-border text-foreground px-3 py-2 rounded-lg text-xs outline-none focus:border-amber-500/50 resize-y min-h-[50px]"
                              value={draft.explanation || ''}
                              onChange={(e) => setDraftCards(prev => ({ ...prev, [idx]: { ...prev[idx], explanation: e.target.value } }))}
                              placeholder="Notas explicativas sobre a frase..."
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <DialogFooter className="mx-0 mb-0 px-6 py-4 border-t border-border/40 bg-muted/30 flex justify-end gap-3 mt-auto">
              <Button
                variant="outline"
                onClick={() => setIsAddToDeckOpen(false)}
                disabled={isAddingToDeck}
                className="rounded-xl font-bold text-xs"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleAddToDeck}
                disabled={isAddingToDeck || selectedLineIdxs.size === 0 || !addToDeckId}
                className="bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs gap-1.5"
              >
                {isAddingToDeck ? (
                  <><Loader2 size={14} className="animate-spin" /> Adicionando...</>
                ) : (
                  `Adicionar ${selectedLineIdxs.size} card${selectedLineIdxs.size !== 1 ? 's' : ''}`
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
