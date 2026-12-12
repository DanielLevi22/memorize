import { useEffect, useState } from 'react';
import { useAI } from '../services/ai/AIContext';
import { listGeminiModels, type GeminiModelOption } from '../services/ai/geminiModels';

/** Escolhe o modelo do Gemini usado em todo o app, entre os disponíveis para a chave salva. */
export function GeminiModelSelect({ disabled, className }: { disabled?: boolean; className?: string }) {
  const { geminiApiKey, geminiModel, setGeminiModel } = useAI();
  const [models, setModels] = useState<GeminiModelOption[]>([]);

  useEffect(() => {
    if (!geminiApiKey.trim()) return;
    let active = true;
    listGeminiModels(geminiApiKey)
      .then((list) => active && setModels(list))
      .catch((err) => console.warn('Lista de modelos do Gemini indisponível:', err));
    return () => {
      active = false;
    };
  }, [geminiApiKey]);

  const flash = models.filter((m) => m.isFlash);
  const others = models.filter((m) => !m.isFlash);
  const renderOption = (m: GeminiModelOption) => (
    <option key={m.id} value={m.id}>{m.label}</option>
  );

  return (
    <select
      aria-label="Modelo do Gemini"
      value={geminiModel}
      onChange={(e) => setGeminiModel(e.target.value)}
      disabled={disabled}
      className={className}
    >
      {/* O modelo salvo continua visível enquanto a lista carrega ou se ele sair do ar */}
      {!models.some((m) => m.id === geminiModel) && <option value={geminiModel}>{geminiModel}</option>}
      {flash.length > 0 && <optgroup label="Flash (rápidos)">{flash.map(renderOption)}</optgroup>}
      {others.length > 0 && <optgroup label="Outros (podem exigir plano pago)">{others.map(renderOption)}</optgroup>}
    </select>
  );
}
