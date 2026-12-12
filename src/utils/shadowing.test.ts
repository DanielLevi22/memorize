import { describe, expect, it } from 'vitest';
import { evaluateAttempt, PASS_SCORE } from './shadowing';

describe('evaluateAttempt', () => {
  it('aceita a frase correta, sem se importar com pontuação e maiúsculas', () => {
    expect(evaluateAttempt('i dont give up', "I don't give up!")).toMatchObject({ score: 100, missedWords: [] });
  });

  it('aponta as palavras que faltaram', () => {
    const result = evaluateAttempt('she the mountain', 'She climbed the mountain yesterday.');
    expect(result.score).toBeLessThan(PASS_SCORE);
    expect(result.missedWords).toEqual(['climbed', 'yesterday']);
    expect(result.diff.filter(w => w.type === 'missing').map(w => w.word)).toEqual(['climbed', 'yesterday.']);
  });

  it('silêncio vale zero', () => {
    expect(evaluateAttempt('', 'Hello there').score).toBe(0);
  });
});
