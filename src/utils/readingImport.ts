import { toast } from 'sonner';
import { db } from '../db/db';
import type { AIService } from '../services/ai/types';
import type { ReadingImportJob, ReadingLine } from '../types';
import { planImport, processChunkWithAI, translateSentences } from './readingProcessor';

/**
 * Importação de textos longos em segundo plano.
 *
 * O trabalho fica no banco e cada bloco é gravado assim que termina. Se a cota acabar, a internet
 * cair ou o app fechar, as frases prontas ficam no texto e a importação continua do mesmo bloco.
 */

const FREE_API_CHUNK = 5;
// Modelos locais têm menos espaço para contexto e resposta
const OLLAMA_CHUNK = 8;
const GEMINI_CHUNK = 30;

let runningJobId: string | null = null;
const listeners = new Set<() => void>();

const setRunning = (id: string | null) => {
  runningJobId = id;
  listeners.forEach(notify => notify());
};

export const getRunningImportId = () => runningJobId;
export const subscribeToImport = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export async function createImportJob(input: {
  textId: string;
  mode: ReadingImportJob['mode'];
  sourceText: string;
  provider: 'gemini' | 'ollama';
  pdfFile?: Blob;
}): Promise<string> {
  const { textId, mode, sourceText, provider, pdfFile } = input;

  const chunkSize = mode === 'mymemory' ? FREE_API_CHUNK : provider === 'ollama' ? OLLAMA_CHUNK : GEMINI_CHUNK;
  const plan = planImport(sourceText, chunkSize);
  if (plan.chunks.length === 0) throw new Error('Nenhuma frase encontrada no texto.');

  const id = crypto.randomUUID();
  await db.transaction('rw', db.texts, db.importJobs, async () => {
    const text = await db.texts.get(textId);
    if (!text) throw new Error('O texto de destino não existe mais.');
    await db.texts.update(textId, {
      rawPdfText: [text.rawPdfText, sourceText.trim()].filter(Boolean).join('\n\n'),
      ...(pdfFile ? { pdfFile } : {}),
      updatedAt: Date.now()
    });
    await db.importJobs.add({
      id, textId, textTitle: text.title, mode, ...plan, nextChunk: 0, addedLines: 0, createdAt: Date.now()
    });
  });
  return id;
}

/** Grava as frases e avança o bloco juntos, para nunca perder nem repetir um bloco. */
async function saveChunk(jobId: string, chunkIndex: number, lines: ReadingLine[]) {
  await db.transaction('rw', db.texts, db.importJobs, async () => {
    const job = await db.importJobs.get(jobId);
    // Descartada pelo usuário, ou bloco já gravado por outra aba
    if (!job || job.nextChunk !== chunkIndex) return;

    const text = await db.texts.get(job.textId);
    if (!text) {
      await db.importJobs.delete(jobId);
      return;
    }
    const allLines = [...text.lines, ...lines];
    await db.texts.update(text.id, {
      lines: allLines,
      fullTextOriginal: allLines.map(l => l.original).join(' '),
      fullTextTranslated: allLines.map(l => l.translated).join(' '),
      updatedAt: Date.now()
    });
    await db.importJobs.update(jobId, { nextChunk: chunkIndex + 1, addedLines: job.addedLines + lines.length });
  });
}

export type ImportResult =
  | { status: 'done'; title: string; addedLines: number }
  | { status: 'paused'; error: string }
  | { status: 'discarded' };

/** Processa os blocos que faltam. Só uma importação roda por vez. */
export async function runImportJob(jobId: string, aiService: AIService): Promise<ImportResult> {
  if (runningJobId) throw new Error('Já existe uma importação em andamento. Aguarde ela terminar.');
  setRunning(jobId);
  try {
    await db.importJobs.update(jobId, { error: undefined });
    for (;;) {
      const job = await db.importJobs.get(jobId);
      if (!job) return { status: 'discarded' };
      if (job.nextChunk >= job.chunks.length) {
        await db.importJobs.delete(jobId);
        return { status: 'done', title: job.textTitle, addedLines: job.addedLines };
      }
      const chunk = job.chunks[job.nextChunk];
      const lines = job.mode === 'gemini'
        ? (await processChunkWithAI(chunk, aiService, job.translations)).lines
        : await translateSentences(chunk, job.translations);
      const contexts = new Map(job.contexts);
      await saveChunk(jobId, job.nextChunk, lines.map(line => {
        const context = contexts.get(line.original);
        return context ? { ...line, context } : line;
      }));
    }
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Erro desconhecido';
    const stillExists = await db.importJobs.update(jobId, { error });
    return stillExists ? { status: 'paused', error } : { status: 'discarded' };
  } finally {
    setRunning(null);
  }
}

/** Roda a importação avisando o resultado, em qualquer tela em que o usuário esteja. */
export async function runImportInBackground(jobId: string, aiService: AIService) {
  try {
    const result = await runImportJob(jobId, aiService);
    if (result.status === 'done') {
      toast.success(`"${result.title}": ${result.addedLines} frases importadas!`);
    } else if (result.status === 'paused') {
      toast.error(`Importação pausada: ${result.error}`, { duration: 10000 });
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Erro ao importar o texto.');
  }
}

/** Cancela o que falta. As frases já importadas continuam no texto. */
export const discardImportJob = (jobId: string) => db.importJobs.delete(jobId);
