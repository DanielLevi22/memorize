import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { db, DEFAULT_PRESET_ID } from '../db/db';
import type { DeckPreset } from '../types';
import { MIN_REVIEWS_TO_OPTIMIZE, optimizeFsrsWeights } from '../utils/fsrsOptimizer';
import { Button } from './ui/button';

/** Revisões dos cards que usam este preset, inclusive de baralhos sem preset definido (que caem no padrão). */
async function loadPresetRevisions(presetId: string) {
  const decks = await db.decks.filter(d => (d.presetId || DEFAULT_PRESET_ID) === presetId).primaryKeys() as string[];
  const cardIds = new Set(await db.cards.where('deckId').anyOf(decks).primaryKeys() as string[]);
  return db.revisions.filter(r => cardIds.has(r.cardId)).toArray();
}

export function FsrsCalibration({ preset }: { preset: DeckPreset }) {
  const [isRunning, setIsRunning] = useState(false);
  const isCalibrated = !!preset.fsrsWeights;

  const saveWeights = (weights: number[] | undefined) =>
    db.presets.update(preset.id, { fsrsWeights: weights, updatedAt: Date.now() });

  const handleCalibrate = async () => {
    setIsRunning(true);
    try {
      const result = await optimizeFsrsWeights(await loadPresetRevisions(preset.id));
      if (result.status === 'insufficient') {
        toast.info(`Ainda há pouco histórico: ${result.reviews} de ${MIN_REVIEWS_TO_OPTIMIZE} revisões necessárias.`);
      } else if (result.status === 'no-improvement') {
        toast.info('Os parâmetros padrão já preveem bem a sua memória. Nada foi alterado.');
      } else {
        await saveWeights(result.weights);
        toast.success(`FSRS calibrado com ${result.reviews} revisões: previsões ${(result.improvement * 100).toFixed(1)}% melhores.`);
      }
    } catch (err) {
      console.error('Erro ao calibrar o FSRS:', err);
      toast.error('Não foi possível calibrar o FSRS.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleReset = async () => {
    await saveWeights(undefined);
    toast.success('Parâmetros padrão do FSRS restaurados.');
  };

  return (
    <div className="space-y-2 rounded-lg border border-border/60 p-3">
      <p className="text-xs text-muted-foreground leading-relaxed">
        <strong className="text-foreground">{isCalibrated ? 'FSRS calibrado para você.' : 'FSRS com parâmetros padrão.'}</strong>{' '}
        A calibração usa seu histórico de revisões, neste aparelho, e vale para todos os baralhos deste preset.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" className="cursor-pointer text-xs" disabled={isRunning} onClick={handleCalibrate}>
          {isRunning && <Loader2 size={13} className="animate-spin" />}
          {isRunning ? 'Calibrando...' : isCalibrated ? 'Calibrar de novo' : 'Calibrar com meu histórico'}
        </Button>
        {isCalibrated && (
          <Button type="button" size="sm" variant="ghost" className="cursor-pointer text-xs" disabled={isRunning} onClick={handleReset}>
            Voltar ao padrão
          </Button>
        )}
      </div>
    </div>
  );
}
