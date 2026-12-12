import { describe, expect, it, vi } from 'vitest';
import { parseCardSuggestion, suggestCard } from './cardAutofill';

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
});
