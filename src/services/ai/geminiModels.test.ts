import { afterEach, describe, expect, it, vi } from 'vitest';
import { listGeminiModels, parseGeminiModels } from './geminiModels';

const model = (id: string, methods = ['generateContent']) => ({
  name: `models/${id}`,
  displayName: id.toUpperCase(),
  supportedGenerationMethods: methods,
});

afterEach(() => vi.unstubAllGlobals());

describe('geminiModels', () => {
  it('mantém só modelos Gemini de texto, do mais novo para o mais antigo', () => {
    const result = parseGeminiModels([
      model('gemini-2.5-flash'),
      model('gemini-2.5-flash-image'),
      model('gemini-2.5-pro-preview-tts'),
      model('gemini-embedding-001', ['embedContent']),
      model('gemma-3-4b-it'),
      model('gemini-10-pro'),
    ]);
    expect(result).toEqual([
      { id: 'gemini-10-pro', label: 'GEMINI-10-PRO', isFlash: false },
      { id: 'gemini-2.5-flash', label: 'GEMINI-2.5-FLASH', isFlash: true },
    ]);
  });

  it('reaproveita a lista da mesma chave e tenta de novo depois de falhar', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValue({ ok: true, json: async () => ({ models: [model('gemini-2.5-flash')] }) });
    vi.stubGlobal('fetch', fetchMock);

    await expect(listGeminiModels('chave')).rejects.toThrow('503');
    expect(await listGeminiModels('chave')).toHaveLength(1);
    await listGeminiModels('chave');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).not.toContain('chave');
  });
});
