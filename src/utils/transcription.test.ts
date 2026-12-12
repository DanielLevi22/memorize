import { afterEach, describe, expect, it, vi } from 'vitest';
import { alignAndCorrectLines, normalizeWhisperModel, requestGroqWhisperTranscription, type TranscriptionControl } from './transcription';

const line = (text: string) => ({ id: text, text, startTime: 0, endTime: 1 });
const control = (over: Partial<TranscriptionControl> = {}): TranscriptionControl => ({
  isCancelled: () => false, getProgress: () => '', setProgress: () => {}, ...over
});

afterEach(() => vi.unstubAllGlobals());

describe('normalizeWhisperModel', () => {
  it('migra modelos antigos e troca desconhecidos pelo padrão', () => {
    expect(normalizeWhisperModel('onnx-community/whisper-base')).toBe('onnx-community/whisper-base_timestamped');
    expect(normalizeWhisperModel('inventado')).toBe('onnx-community/whisper-tiny_timestamped');
  });
});

describe('alignAndCorrectLines', () => {
  it('troca um a um quando as quantidades batem', () => {
    expect(alignAndCorrectLines([line('helo')], [' hello ']).map(l => l.text)).toEqual(['hello']);
  });
  it('procura a frase mais parecida e mantém a que não tem par', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = alignAndCorrectLines([line('it was cold outsid'), line('zzzz')], ['She left.', 'It was cold outside.', 'Goodbye.']);
    expect(result.map(l => l.text)).toEqual(['It was cold outside.', 'zzzz']);
  });
});

describe('transcrição em nuvem', () => {
  it('envia o idioma e converte os segmentos em linhas', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ segments: [{ start: 1.234, end: null, text: ' Hi ' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await requestGroqWhisperTranscription(new Blob(), 'k', { audioLanguage: 'en', control: control() });
    expect(result).toMatchObject([{ text: 'Hi', startTime: 1.23, endTime: 4.23 }]);
    expect((fetchMock.mock.calls[0][1].body as FormData).get('language')).toBe('en');
  });
  it('para a espera de nova tentativa quando o usuário cancela', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    let cancelled = false;
    const run = requestGroqWhisperTranscription(new Blob(), 'k', {
      audioLanguage: 'auto', control: control({ isCancelled: () => cancelled, setProgress: () => { cancelled = true; } })
    });
    await expect(run).rejects.toThrow('CanceledByUser');
  });
});
