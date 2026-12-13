import { useEffect, useMemo, useRef, useState } from 'react';
import { Ear, Mic, Pause, Play, RotateCcw, SkipForward, Sparkles } from 'lucide-react';
import type { ErrorSource } from '../utils/errorCards';
import { evaluateAttempt, isSpeechRecognitionSupported, listenOnce, PASS_SCORE, type ShadowingAttempt } from '../utils/shadowing';
import { logPractice } from '../utils/practiceLog';
import { markSpeakingPractice } from '../utils/todayPlan';
import { SaveErrorsButton } from './SaveErrorsButton';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Progress } from './ui/progress';

export interface ShadowingLine {
  text: string;
  translation?: string;
}

interface ShadowingDialogProps {
  lines: ShadowingLine[];
  startIndex?: number;
  /** Toca a frase modelo e resolve quando ela termina ou quando o sinal é cancelado. */
  playLine: (index: number, signal: AbortSignal) => Promise<void>;
  source: ErrorSource;
  onClose: () => void;
}

type Phase = 'playing' | 'listening' | 'result' | 'paused' | 'done';

const MAX_ATTEMPTS = 3;

const wait = (ms: number, signal: AbortSignal) => new Promise<void>(resolve => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
});

/** Ouvir, repetir, ver o resultado e seguir, sem precisar clicar a cada frase. */
export function ShadowingDialog({ lines, startIndex = 0, playLine, source, onClose }: ShadowingDialogProps) {
  const [index, setIndex] = useState(Math.min(Math.max(0, startIndex), lines.length - 1));
  const [phase, setPhase] = useState<Phase>('paused');
  const [attempt, setAttempt] = useState<ShadowingAttempt | null>(null);
  const [best, setBest] = useState<Record<number, ShadowingAttempt>>({});
  const [message, setMessage] = useState('');
  const sessionRef = useRef<AbortController | null>(null);
  const supported = isSpeechRecognitionSupported();

  useEffect(() => () => sessionRef.current?.abort(), []);

  const stop = () => {
    sessionRef.current?.abort();
    setPhase('paused');
  };

  const run = async (from: number) => {
    sessionRef.current?.abort();
    const session = new AbortController();
    sessionRef.current = session;
    const { signal } = session;
    setMessage('');

    try {
      for (let i = from; i < lines.length; i++) {
        if (!lines[i].text.trim()) continue;
        setIndex(i);
        for (let tries = 1; tries <= MAX_ATTEMPTS; tries++) {
          setAttempt(null);
          setPhase('playing');
          await playLine(i, signal);
          if (signal.aborted) return;

          setPhase('listening');
          const spoken = await listenOnce(signal);
          if (signal.aborted) return;
          if (!spoken) {
            setMessage('Não ouvi nada. Continue quando quiser.');
            setPhase('paused');
            return;
          }

          const result = evaluateAttempt(spoken, lines[i].text);
          markSpeakingPractice();
          void logPractice('shadowing', 1, lines[i].text);
          setAttempt(result);
          setBest(prev => (result.score >= (prev[i]?.score ?? 0) ? { ...prev, [i]: result } : prev));
          setPhase('result');
          const passed = result.score >= PASS_SCORE;
          await wait(passed ? 1500 : 2500, signal);
          if (signal.aborted) return;
          if (passed) break;
        }
      }
      setPhase('done');
    } catch (err) {
      if (signal.aborted) return;
      setMessage(err instanceof Error ? err.message : 'O treino foi interrompido.');
      setPhase('paused');
    }
  };

  const skip = () => {
    if (index + 1 < lines.length) run(index + 1);
    else {
      sessionRef.current?.abort();
      setPhase('done');
    }
  };

  const results = Object.values(best);
  const average = results.length ? Math.round(results.reduce((sum, r) => sum + r.score, 0) / results.length) : 0;
  const missedItems = useMemo(() => {
    const seen = new Set<string>();
    return Object.entries(best).flatMap(([i, result]) =>
      result.missedWords
        .filter(word => !seen.has(word) && !!seen.add(word))
        .map(word => ({ front: word, context: lines[Number(i)].text }))
    );
  }, [best, lines]);

  const line = lines[index];
  const running = phase === 'playing' || phase === 'listening' || phase === 'result';

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent
        className="bg-card border-border text-foreground sm:max-w-xl rounded-2xl p-6 gap-5"
        // Os atalhos da tela de trás (espaço, setas) não podem agir durante o treino
        onKeyDown={e => e.nativeEvent.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Ear size={18} className="text-primary" /> Shadowing
          </DialogTitle>
          <DialogDescription className="text-xs">
            Ouça a frase e repita em voz alta. O treino segue sozinho para a próxima. De preferência, use fones.
          </DialogDescription>
        </DialogHeader>

        {!supported ? (
          <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">
            Este navegador não reconhece fala. Use o Chrome ou o Edge.
          </p>
        ) : phase === 'done' ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <Sparkles size={32} className="text-emerald-500" />
            <p className="text-xl font-black">Treino concluído!</p>
            <p className="text-sm text-muted-foreground">
              {results.length} frase(s) praticada(s), precisão média de <strong className="text-foreground">{average}%</strong>.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <Progress value={(index / lines.length) * 100} className="h-1.5 bg-muted" />
              <p className="text-right text-[10px] font-bold text-muted-foreground">Frase {index + 1} de {lines.length}</p>
            </div>

            <div className="min-h-24 space-y-2 text-center">
              <p className="text-lg font-bold leading-relaxed">
                {attempt
                  ? attempt.diff.map((word, i) => (
                      <span
                        key={i}
                        className={
                          word.type === 'correct' ? 'text-emerald-600 dark:text-emerald-400'
                            : word.type === 'missing' ? 'text-amber-600 dark:text-amber-400 underline decoration-dotted'
                              : 'text-red-500 line-through'
                        }
                      >
                        {word.word}{' '}
                      </span>
                    ))
                  : line.text}
              </p>
              {line.translation && <p className="text-xs text-muted-foreground">{line.translation}</p>}
            </div>

            <div aria-live="polite" className="flex min-h-10 items-center justify-center gap-2 text-sm font-bold">
              {phase === 'playing' && <><Ear size={16} className="text-primary animate-pulse" /> Ouça...</>}
              {phase === 'listening' && <><Mic size={16} className="text-red-500 animate-pulse" /> Sua vez, repita!</>}
              {phase === 'result' && attempt && (
                <span className={attempt.score >= PASS_SCORE ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                  {attempt.score}% {attempt.score >= PASS_SCORE ? 'Muito bem!' : 'Sublinhado: o que faltou.'}
                </span>
              )}
              {phase === 'paused' && <span className="text-muted-foreground">{message || 'Pronto para começar?'}</span>}
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {supported && phase !== 'done' && (
            <>
              <Button variant="outline" onClick={() => run(index)} title="Repetir a frase" className="rounded-xl gap-1.5 text-xs font-bold cursor-pointer">
                <RotateCcw size={14} /> Repetir
              </Button>
              <Button onClick={running ? stop : () => run(index)} className="rounded-xl gap-1.5 px-5 text-xs font-bold cursor-pointer">
                {running ? <><Pause size={14} /> Pausar</> : <><Play size={14} /> {results.length ? 'Continuar' : 'Começar'}</>}
              </Button>
              <Button variant="outline" onClick={skip} title="Pular a frase" className="rounded-xl gap-1.5 text-xs font-bold cursor-pointer">
                <SkipForward size={14} /> Pular
              </Button>
            </>
          )}
          {phase === 'done' && (
            <Button variant="outline" onClick={() => run(0)} className="rounded-xl gap-1.5 text-xs font-bold cursor-pointer">
              <RotateCcw size={14} /> Treinar do começo
            </Button>
          )}
          {!running && (
            <SaveErrorsButton source={source} items={missedItems} label={`Salvar ${missedItems.length} palavra(s) para revisar`} className="rounded-xl" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
