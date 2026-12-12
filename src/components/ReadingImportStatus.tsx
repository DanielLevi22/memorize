import { useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Loader2, PauseCircle } from 'lucide-react';
import { db } from '../db/db';
import { useAI } from '../services/ai/AIContext';
import { discardImportJob, getRunningImportId, runImportInBackground, subscribeToImport } from '../utils/readingImport';
import { Button } from './ui/button';
import { Progress } from './ui/progress';

/** Andamento das importações de texto, visível em todas as telas do painel. */
export function ReadingImportStatus() {
  const jobs = useLiveQuery(() => db.importJobs.orderBy('createdAt').toArray());
  const runningId = useSyncExternalStore(subscribeToImport, getRunningImportId);
  const { aiService } = useAI();

  if (!jobs?.length) return null;

  return (
    <div className="border-b border-border bg-card divide-y divide-border/60">
      {jobs.map(job => {
        const isRunning = job.id === runningId;
        return (
          <div key={job.id} role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
            {isRunning
              ? <Loader2 size={16} className="shrink-0 animate-spin text-violet-500" />
              : <PauseCircle size={16} className="shrink-0 text-amber-500" />}
            <div className="min-w-0 flex-1 basis-48 space-y-1">
              <p className="truncate text-xs font-bold text-foreground">
                {isRunning ? 'Importando' : 'Importação pausada'}: {job.textTitle}
              </p>
              <Progress value={(job.nextChunk / job.chunks.length) * 100} className="h-1 bg-muted" />
              <p className="text-[10px] font-semibold text-muted-foreground wrap-anywhere">
                {job.nextChunk} de {job.chunks.length} blocos prontos, {job.addedLines} frases salvas
                {!isRunning && job.error ? `. ${job.error}` : ''}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              {!isRunning && (
                <Button
                  onClick={() => runImportInBackground(job.id, aiService)}
                  disabled={!!runningId}
                  className="h-8 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Continuar
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => discardImportJob(job.id)}
                title="As frases já importadas continuam no texto"
                className="h-8 rounded-xl text-xs font-bold cursor-pointer"
              >
                {isRunning ? 'Parar' : 'Descartar'}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
