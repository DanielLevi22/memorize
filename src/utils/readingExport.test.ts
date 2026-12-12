import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/db';
import { appendLines, fillMissingTranslations } from './readingExport';

const line = (original: string, translated = '') => ({ id: crypto.randomUUID(), original, translated, highlights: [], mastered: false });
const translations = async () => (await db.texts.get('t'))!.lines.map(l => l.translated);

const ok = (url: string) => {
  const translatedText = `pt ${new URL(url).searchParams.get('q')}`;
  return { ok: true, json: async () => ({ responseStatus: 200, responseData: { translatedText } }) };
};
const fetchMock = vi.fn();

beforeEach(async () => {
  fetchMock.mockReset().mockImplementation(async (url: string) => ok(url));
  vi.stubGlobal('fetch', fetchMock);
  await db.texts.put({
    id: 't', title: 'Música', type: 'transcription', showInReadings: true, fullTextOriginal: '', fullTextTranslated: '',
    lines: [line('Hello'), line('Chorus'), line('Bye', 'Tchau'), line('Chorus')], createdAt: 1, updatedAt: 1
  });
});

describe('tradução das frases exportadas', () => {
  it('traduz só o que falta, e versos repetidos uma vez só', async () => {
    await fillMissingTranslations('t', ['Hello', 'Chorus', 'Chorus']);
    expect(await translations()).toEqual(['pt Hello', 'pt Chorus', 'Tchau', 'pt Chorus']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((await db.texts.get('t'))!.fullTextTranslated).toBe('pt Hello\npt Chorus\nTchau\npt Chorus');
  });

  it('guarda o que traduziu ao falhar e continua do ponto em que parou', async () => {
    fetchMock.mockImplementationOnce(async (url: string) => ok(url)).mockRejectedValueOnce(new Error('cota'));
    await expect(fillMissingTranslations('t', ['Hello', 'Chorus'])).rejects.toThrow('cota');
    expect(await translations()).toEqual(['pt Hello', '', 'Tchau', '']);

    await fillMissingTranslations('t', ['Hello', 'Chorus']);
    expect(await translations()).toEqual(['pt Hello', 'pt Chorus', 'Tchau', 'pt Chorus']);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('inclui frases anexadas enquanto a tradução já está rodando', async () => {
    const first = fillMissingTranslations('t', ['Hello']);
    await appendLines('t', [line('New')]);
    await fillMissingTranslations('t', ['New']);
    await first;
    expect(await translations()).toEqual(['pt Hello', '', 'Tchau', '', 'pt New']);
  });
});
