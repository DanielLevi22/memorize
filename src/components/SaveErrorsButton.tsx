import { useState } from 'react';
import { Check, Loader2, Target } from 'lucide-react';
import { toast } from 'sonner';
import { addErrorCards, describeErrorCards, type ErrorItem, type ErrorSource } from '../utils/errorCards';
import { Button } from './ui/button';

interface SaveErrorsButtonProps {
  items: ErrorItem[];
  source: ErrorSource;
  label: string;
  className?: string;
}

/** Transforma os erros do aluno em cards de revisão. */
export function SaveErrorsButton({ items, source, label, className = '' }: SaveErrorsButtonProps) {
  const [isSaving, setIsSaving] = useState(false);
  // Guarda o que foi salvo, e não um simples "sim": novos erros voltam a habilitar o botão
  const [savedKey, setSavedKey] = useState('');
  const key = items.map(item => item.front).join('\n');
  const isSaved = savedKey !== '' && savedKey === key;

  if (items.length === 0) return null;

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const result = await addErrorCards(items, source);
      if (result.failed > 0) {
        toast.warning(describeErrorCards(result));
      } else {
        toast.success(describeErrorCards(result));
        setSavedKey(key);
      }
    } catch (err) {
      console.error('Erro ao salvar cards de erros:', err);
      toast.error('Não foi possível criar os cards.');
    } finally {
      setIsSaving(false);
    }
  };

  const Icon = isSaving ? Loader2 : isSaved ? Check : Target;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={`cursor-pointer font-bold text-xs gap-1.5 ${className}`}
      disabled={isSaving || isSaved}
      onClick={handleSave}
    >
      <Icon size={13} className={isSaving ? 'animate-spin' : ''} />
      {isSaving ? 'Criando cards...' : isSaved ? 'Salvo nos seus cards' : label}
    </Button>
  );
}
