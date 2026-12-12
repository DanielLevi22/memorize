import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/db';
import { createImportJob, discardImportJob, runImportJob } from './readingImport';

// Ollama usa blocos de 8 frases: 20 frases viram 3 blocos
const source = Array.from({ length: 20 }, (_, i) => `Sentence number ${i}.`).join('\n');

const reply = async ({ messages }: any) => {
  const chunk: string = messages[0].content.split('TEXTO DO BLOCO A SER PROCESSADO:')[1];
  const lines = chunk.trim().split('\n').map(original => ({ original, translated: `pt ${original}`, highlights: [] }));
  return JSON.stringify({ title: 'T', lines });
};

const create = () => createImportJob({ textId: 't', mode: 'gemini', sourceText: source, provider: 'ollama' });
const originals = async () => (await db.texts.get('t'))!.lines.map(l => l.original);

beforeEach(async () => {
  await db.importJobs.clear();
  await db.texts.put({
    id: 't', title: 'Livro', type: 'reading', showInReadings: true, fullTextOriginal: '', fullTextTranslated: '',
    lines: [], createdAt: 1, updatedAt: 1
  });
});

describe('importação de textos', () => {
  it('guarda os blocos prontos ao falhar e continua de onde parou, sem repetir', async () => {
    const id = await create();
    const failing = vi.fn(reply).mockImplementationOnce(reply).mockImplementationOnce(reply)
      .mockRejectedValueOnce(new Error('cota excedida'));
    expect(await runImportJob(id, { generateContent: failing })).toEqual({ status: 'paused', error: 'cota excedida' });
    expect(await originals()).toHaveLength(16);
    expect(await db.importJobs.get(id)).toMatchObject({ nextChunk: 2, error: 'cota excedida' });

    const resumed = vi.fn(reply);
    expect(await runImportJob(id, { generateContent: resumed })).toEqual({ status: 'done', title: 'Livro', addedLines: 20 });
    expect(resumed).toHaveBeenCalledTimes(1);
    expect(await originals()).toEqual(source.split('\n'));
    expect(await db.importJobs.count()).toBe(0);
  });

  it('descartar no meio interrompe e mantém as frases prontas', async () => {
    const id = await create();
    const generateContent = vi.fn(reply).mockImplementationOnce(reply).mockImplementationOnce(async request => {
      await discardImportJob(id);
      return reply(request);
    });
    expect(await runImportJob(id, { generateContent })).toEqual({ status: 'discarded' });
    expect(await originals()).toHaveLength(8);
  });

  it('preserva edições feitas no texto durante a importação', async () => {
    const id = await create();
    const generateContent = vi.fn(reply).mockImplementationOnce(reply).mockImplementationOnce(async request => {
      const text = (await db.texts.get('t'))!;
      await db.texts.update('t', { lines: text.lines.slice(1) });
      return reply(request);
    });
    await runImportJob(id, { generateContent });
    expect(await originals()).toEqual(source.split('\n').slice(1));
  });

  it('recusa uma segunda importação simultânea', async () => {
    const [a, b] = [await create(), await create()];
    const first = runImportJob(a, { generateContent: reply });
    await expect(runImportJob(b, { generateContent: reply })).rejects.toThrow('em andamento');
    await first;
  });
});
