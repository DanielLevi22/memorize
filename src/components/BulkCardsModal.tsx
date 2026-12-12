import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ListPlus, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAI } from '../services/ai/AIContext';
import type { Deck } from '../types';
import { BULK_CHUNK, parseBulkList, suggestCards, type BulkCard } from '../utils/cardAutofill';
import { translateWithMyMemory } from '../utils/readingProcessor';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Progress } from './ui/progress';
import { Textarea } from './ui/textarea';

interface BulkCardsModalProps {
  deck: Deck;
  onClose: () => void;
  onSave: (deckId: string, cards: { front: string; back: string; context: string; explanation: string }[]) => Promise<void>;
}

/** Cola uma lista de frases, completa com a IA e revisa antes de salvar. */
export function BulkCardsModal({ deck, onClose, onSave }: BulkCardsModalProps) {
  const { aiService, aiProvider, geminiApiKey } = useAI();
  const hasAI = aiProvider === 'ollama' || !!geminiApiKey.trim();
  const [input, setInput] = useState('');
  const [cards, setCards] = useState<BulkCard[] | null>(null);
  const [isFilling, setIsFilling] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const closedRef = useRef(false);

  useEffect(() => {
    closedRef.current = false;
    return () => { closedRef.current = true; };
  }, []);

  const parsedCount = parseBulkList(input).length;
  const missing = cards?.filter(c => c.selected && !c.back.trim()).length ?? 0;
  const ready = cards?.filter(c => c.selected && c.back.trim() && c.front.trim()) ?? [];

  const patch = (id: string, change: Partial<BulkCard>) =>
    setCards(prev => prev && prev.map(c => (c.id === id ? { ...c, ...change } : c)));

  /** Completa só o que está sem tradução: se falhar no meio, basta chamar de novo. */
  const fill = async (list: BulkCard[]) => {
    setIsFilling(true);
    const pending = list.filter(c => c.selected && !c.back.trim());
    const size = hasAI ? BULK_CHUNK : 1;
    try {
      for (let i = 0; i < pending.length && !closedRef.current; i += size) {
        const chunk = pending.slice(i, i + size);
        const suggestions = hasAI
          ? await suggestCards(chunk.map(c => c.front), aiService)
          : [{ translation: await translateWithMyMemory(chunk[0].front), example: '', explanation: '' }];
        chunk.forEach((card, position) => {
          const suggestion = suggestions[position];
          if (suggestion) patch(card.id, { back: suggestion.translation, context: suggestion.example, explanation: suggestion.explanation });
        });
      }
    } catch (err) {
      if (!closedRef.current) toast.error(err instanceof Error ? err.message : 'Não foi possível completar a lista.');
    } finally {
      setIsFilling(false);
    }
  };

  const handleReview = () => {
    const list = parseBulkList(input);
    setCards(list);
    void fill(list);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(deck.id, ready.map(({ front, back, context, explanation }) => ({ front, back, context, explanation })));
      onClose();
    } catch (err) {
      console.error('Erro ao salvar os cartões:', err);
      toast.error('Não foi possível salvar os cartões.');
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="bg-card border-border text-foreground sm:max-w-2xl rounded-2xl p-0 gap-0 flex flex-col overflow-hidden">
        <DialogHeader className="border-b border-border p-5">
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <ListPlus size={18} className="text-violet-500" /> Adicionar vários cartões
          </DialogTitle>
          <DialogDescription className="text-xs">
            {cards
              ? 'Revise antes de salvar. Cartões sem tradução não são salvos.'
              : `Destino: ${deck.name}. Uma frase por linha. Se já tiver a tradução, escreva "get over = superar".`}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {!cards ? (
            <Textarea
              autoFocus
              aria-label="Lista de frases"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={'get over\nrun out of\nI look forward to hearing from you.'}
              className="min-h-56 max-h-[50dvh] rounded-xl"
            />
          ) : (
            <div className="space-y-3">
              {isFilling && <Progress value={((cards.length - missing) / cards.length) * 100} className="h-1 bg-muted" />}
              {cards.map((card, i) => (
                <div key={card.id} className={`flex gap-3 rounded-xl border border-border p-3 ${card.selected ? '' : 'opacity-50'}`}>
                  <input
                    type="checkbox"
                    aria-label={`Incluir cartão ${i + 1}`}
                    checked={card.selected}
                    onChange={e => patch(card.id, { selected: e.target.checked })}
                    className="mt-2 h-4 w-4 shrink-0 cursor-pointer accent-violet-600"
                  />
                  <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                    <Input aria-label={`Frente ${i + 1}`} value={card.front} onChange={e => patch(card.id, { front: e.target.value })} className="text-xs" />
                    <Input
                      aria-label={`Verso ${i + 1}`}
                      value={card.back}
                      placeholder={isFilling ? 'Preenchendo...' : 'Sem tradução'}
                      onChange={e => patch(card.id, { back: e.target.value })}
                      className="text-xs"
                    />
                    <Input
                      aria-label={`Exemplo ${i + 1}`}
                      value={card.context}
                      placeholder="Exemplo (opcional)"
                      onChange={e => patch(card.id, { context: e.target.value })}
                      className="text-xs sm:col-span-2"
                    />
                    {card.explanation && <p className="text-[11px] text-muted-foreground sm:col-span-2">💡 {card.explanation}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="m-0 flex-row flex-wrap justify-end gap-2 rounded-none">
          {!cards ? (
            <Button onClick={handleReview} disabled={parsedCount === 0} className="rounded-xl gap-1.5 text-xs font-bold cursor-pointer">
              <Sparkles size={14} /> {hasAI ? 'Preencher com IA' : 'Traduzir'} ({parsedCount})
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => setCards(null)} disabled={isFilling || isSaving} className="mr-auto rounded-xl gap-1.5 text-xs font-bold cursor-pointer">
                <ArrowLeft size={14} /> Voltar à lista
              </Button>
              {missing > 0 && (
                <Button variant="outline" onClick={() => fill(cards)} disabled={isFilling || isSaving} className="rounded-xl gap-1.5 text-xs font-bold cursor-pointer">
                  {isFilling ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  {isFilling ? 'Preenchendo...' : `Completar ${missing} restante(s)`}
                </Button>
              )}
              <Button onClick={handleSave} disabled={isFilling || isSaving || ready.length === 0} className="rounded-xl text-xs font-bold cursor-pointer">
                Salvar {ready.length} cartão(ões)
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
