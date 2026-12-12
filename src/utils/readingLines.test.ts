import { describe, expect, it } from 'vitest';
import { moveLine, patchLine } from './readingLines';

const line = (id: string) => ({ id, original: id, translated: '', highlights: [], mastered: false });

describe('frases da leitura', () => {
  it('altera a frase certa mesmo quando a posição mudou', () => {
    const now = [line('novo'), line('a'), line('b')];
    expect(patchLine(now, line('a'), 0, { translated: 'x' }).map(l => l.translated)).toEqual(['', 'x', '']);
  });
  it('não altera nada se a frase já foi apagada', () => {
    const now = [line('b')];
    expect(patchLine(now, line('a'), 0, { translated: 'x' })).toEqual(now);
  });
  it('move uma frase e ignora posições inválidas', () => {
    const now = [line('a'), line('b'), line('c')];
    expect(moveLine(now, 0, 2).map(l => l.id)).toEqual(['b', 'c', 'a']);
    expect(moveLine(now, -1, 2)).toBe(now);
  });
});
