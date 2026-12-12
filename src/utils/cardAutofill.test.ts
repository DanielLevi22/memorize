import { describe, expect, it, vi } from 'vitest';
import { parseBulkList, parseCardSuggestion, suggestCard, suggestCards } from './cardAutofill';

describe('cardAutofill', () => {
  it('lê o JSON mesmo dentro de um bloco de código e tolera campos ausentes', () => {
    expect(parseCardSuggestion('```json\n{"translation":" superar ","example":"I got over it."}\n```')).toEqual({
      translation: 'superar', example: 'I got over it.', explanation: ''
    });
  });

  it('recusa respostas sem tradução ou que não são JSON', () => {
    expect(() => parseCardSuggestion('{"example":"x"}')).toThrow('tradução');
    expect(() => parseCardSuggestion('desculpe')).toThrow('formato');
  });

  it('envia o termo digitado', async () => {
    const generateContent = vi.fn().mockResolvedValue('{"translation":"superar","example":"","explanation":""}');
    await suggestCard(' get over ', { generateContent });
    expect(generateContent.mock.calls[0][0].messages[0].content).toContain('"get over"');
  });

  it('lê a lista colada, com marcadores, traduções prontas e repetidas', () => {
    const cards = parseBulkList('1. get over\n- well-known\n\nrun out of = ficar sem\nGive up\tdesistir\nGet over\nlook after - cuidar');
    expect(cards.map(c => [c.front, c.back])).toEqual([
      ['get over', ''], ['well-known', ''], ['run out of', 'ficar sem'], ['Give up', 'desistir'], ['look after', 'cuidar']
    ]);
  });

  it('casa as respostas em lote pelo número, mesmo fora de ordem ou faltando', async () => {
    const generateContent = vi.fn().mockResolvedValue(JSON.stringify({
      cards: [{ number: 3, translation: 'três' }, { number: 1, translation: 'um' }, { number: 9, translation: 'sobra' }]
    }));
    const result = await suggestCards(['a', 'b', 'c'], { generateContent });
    expect(result.map(r => r?.translation ?? null)).toEqual(['um', null, 'três']);
  });
});
