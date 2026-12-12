import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, CheckCircle2, Circle, Flame, Layers, ListChecks, Mic } from 'lucide-react';
import { db } from '../db/db';
import type { ReadingSession } from '../types';
import { Button } from '../components/ui/button';
import { Card as ShadcnCard } from '../components/ui/card';
import type { CefrLevel } from '../utils/cefrLevelContent';
import { ERROR_DECK_ID } from '../utils/errorCards';
import { hasSpokenToday, isReviewDone, pickDailyReading } from '../utils/todayPlan';

export interface TodayDeck {
  id: string;
  name: string;
  pending: number;
}

interface TodayPageProps {
  /** Baralhos com algo a estudar hoje. */
  decks: TodayDeck[];
  studiedToday: number;
  dailyGoal: number;
  streak: number;
  readingSessions?: ReadingSession[];
  onStudyDeck: (deckId: string, mode?: 'speaking') => void;
  onOpenText: (textId: string) => void;
  onOpenLibrary: () => void;
  onOpenConversation: () => void;
}

function PlanStep({ done, icon, title, description, children }: {
  done: boolean;
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <ShadcnCard className={`p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center gap-4 ${done ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border bg-card'}`}>
      <div className="flex items-start gap-3 flex-1 min-w-0">
        {done
          ? <CheckCircle2 size={22} className="text-emerald-500 shrink-0 mt-0.5" aria-label="Concluído" />
          : <Circle size={22} className="text-muted-foreground/50 shrink-0 mt-0.5" aria-label="Pendente" />}
        <div className="min-w-0">
          <h3 className="font-bold text-sm text-foreground flex items-center gap-2">{icon}{title}</h3>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">{children}</div>
    </ShadcnCard>
  );
}

const currentLevel = () => (
  localStorage.getItem('memorize_cefr_unlocked_level') || localStorage.getItem('memorize_cefr_start_level') || 'A1'
) as CefrLevel;

export function TodayPage({
  decks, studiedToday, dailyGoal, streak, readingSessions, onStudyDeck, onOpenText, onOpenLibrary, onOpenConversation
}: TodayPageProps) {
  const [level] = useState(currentLevel);
  const texts = useLiveQuery(() => db.texts.filter(t => !!t.cefrLevel && t.showInReadings !== false).toArray());
  const reading = pickDailyReading(texts ?? [], level);

  // Os textos da trilha já trazem o nível no título; os marcados pelo usuário, não
  const levelTag = `(${reading?.cefrLevel})`;
  const readingTitle = reading?.title.includes(levelTag) ? reading.title : `${reading?.title} ${levelTag}`;

  const remaining = decks.reduce((sum, deck) => sum + deck.pending, 0);
  // Erros recentes primeiro; depois o baralho com mais cards acumulados
  const nextDeck = decks.find(d => d.id === ERROR_DECK_ID) ?? [...decks].sort((a, b) => b.pending - a.pending)[0];

  const startOfToday = new Date().setHours(0, 0, 0, 0);
  const reviewDone = isReviewDone(studiedToday, dailyGoal, remaining);
  const readingDone = (readingSessions ?? []).some(s => s.timestamp >= startOfToday && s.wordsRead > 0);
  const speakingDone = hasSpokenToday();
  const doneCount = [reviewDone, readingDone, speakingDone].filter(Boolean).length;

  const reviewDescription = remaining === 0
    ? 'Nenhum card pendente por hoje.'
    : `${studiedToday} de ${dailyGoal} revisões da meta. Próximo baralho: ${nextDeck.name} (${nextDeck.pending} pendentes).`;

  return (
    <div className="space-y-5 w-full max-w-3xl mx-auto px-2 md:px-6 py-4">
      <div className="space-y-3 pb-4 border-b border-border/40">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl md:text-3xl font-black tracking-tight text-foreground flex items-center gap-2.5">
            <span className="p-2 bg-primary/10 rounded-xl text-primary"><ListChecks size={24} /></span>
            Plano de Hoje
          </h2>
          {streak > 0 && (
            <span className="flex items-center gap-1 text-sm font-bold text-amber-500" title="Dias seguidos de estudo">
              <Flame size={16} /> {streak}
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {doneCount === 3 ? 'Tudo feito por hoje. Até amanhã! 🎉' : `${doneCount} de 3 atividades concluídas.`}
        </p>
        <div
          className="w-full bg-muted h-2 rounded-full overflow-hidden"
          role="progressbar" aria-valuemin={0} aria-valuemax={3} aria-valuenow={doneCount} aria-label="Progresso do dia"
        >
          <div className="bg-emerald-500 h-full rounded-full transition-all duration-300" style={{ width: `${(doneCount / 3) * 100}%` }} />
        </div>
      </div>

      <PlanStep done={reviewDone} icon={<Layers size={15} />} title="Revisar" description={reviewDescription}>
        {nextDeck && (
          <Button className="cursor-pointer font-bold" variant={reviewDone ? 'outline' : 'default'} onClick={() => onStudyDeck(nextDeck.id)}>
            {reviewDone ? 'Continuar' : 'Revisar agora'}
          </Button>
        )}
      </PlanStep>

      <PlanStep
        done={readingDone}
        icon={<BookOpen size={15} />}
        title="Ler"
        description={reading ? readingTitle : 'Você concluiu todos os textos da trilha.'}
      >
        {reading && (
          <Button className="cursor-pointer font-bold" variant={readingDone ? 'outline' : 'default'} onClick={() => onOpenText(reading.id)}>
            {reading.lines.some(l => l.mastered) ? 'Continuar leitura' : 'Ler agora'}
          </Button>
        )}
        <Button className="cursor-pointer" variant="ghost" onClick={onOpenLibrary}>Escolher outro</Button>
      </PlanStep>

      <PlanStep
        done={speakingDone}
        icon={<Mic size={15} />}
        title="Falar"
        description="Pronuncie seus cards em voz alta ou converse com um parceiro de IA."
      >
        {nextDeck && (
          <Button className="cursor-pointer font-bold" variant={speakingDone ? 'outline' : 'default'} onClick={() => onStudyDeck(nextDeck.id, 'speaking')}>
            Falar meus cards
          </Button>
        )}
        <Button className="cursor-pointer" variant="ghost" onClick={onOpenConversation}>Conversar</Button>
      </PlanStep>
    </div>
  );
}
