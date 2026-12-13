import { describe, expect, it } from 'vitest';
import '../../extensao/nucleo.js';
import '../../extensao/escolha.js';

interface Known { keys: Set<string>; words: Set<string>; expressions: Set<string> }
interface Rating { score: number; focus: [number, number]; why: string; expression?: string }
interface Item { text: string; score: number; positionMs: number; expression?: string }
const picker = (globalThis as any).MemorizeEscolha as {
  rate: (text: string, known: Known) => Rating | undefined;
  prepareKnown: (phrases?: string[]) => Known;
  addCandidate: (items: Item[], item: Item) => Item[] | undefined;
};
const nothing = picker.prepareKnown();
const focus = (text: string, known = nothing) => {
  const rating = picker.rate(text, known);
  return rating && text.slice(...rating.focus);
};

describe('escolha das frases', () => {
  it('encontra a expressão mesmo flexionada ou com palavras no meio', () => {
    expect(focus('I ran out of patience.')).toBe('ran out of');
    expect(focus('We need to figure this out tonight.')).toBe('figure this out');
    expect(focus('She turned down the offer twice.')).toBe('turned down');
    expect(focus('That’s none of your business.')).toBe('none of your business');
    expect(focus("I'll get back to you on that.")).toBe('get back to');
    expect(focus('You changed your mind again?')).toBe('changed your mind');
  });

  it('recusa o que não ensina ou não é uma frase inteira', () => {
    for (const text of [
      'Yeah.', 'Come on!', 'We need to figure this', 'out before tonight.', 'I was going to figure it out...', 'PREVIOUSLY ON THE SHOW.',
      'I gave up. He gave up. We all gave up.', 'We found 12 bodies over there.', 'I know you are here.', 'Agent Keen works for Reddington.',
      "It's a very long sentence that never seems to end because the speaker keeps on talking about it all day."
    ]) expect(picker.rate(text, nothing), text).toBeUndefined();
  });

  it('considera os cartões que o usuário já tem', () => {
    const known = picker.prepareKnown(["We're running out of time.", 'I gave up.']);
    expect(picker.rate('I ran out of patience.', known)).toBeUndefined();
    expect(picker.rate('I gave up!', known)).toBeUndefined();
    expect(picker.rate('She turned down the offer twice.', known)!.why).toBe('Você ainda não tem “turn down”');
  });

  it('aceita uma palavra nova em uma pergunta simples, e prefere sem nomes próprios', () => {
    expect(picker.rate('Why would you want a lawyer?', nothing)!.why).toBe('Palavra nova: “lawyer”');
    const plain = picker.rate('You have to calm down now.', nothing)!.score;
    expect(picker.rate('You have to calm down, Peter.', nothing)?.score ?? 0).toBeLessThan(plain);
  });

  it('mantém as melhores, sem repetir frase nem expressão', () => {
    const item = (text: string, score: number, expression?: string): Item => ({ text, score, positionMs: score, expression });
    let items: Item[] = [];
    for (let i = 0; i < 12; i++) items = picker.addCandidate(items, item(`phrase ${String.fromCharCode(97 + i)}`, 5 + i))!;
    expect(items).toHaveLength(12);
    expect(picker.addCandidate(items, item('weak one', 5))).toBeUndefined();
    expect(picker.addCandidate(items, item('Phrase B!', 50))).toBeUndefined();
    const better = picker.addCandidate(items, item('best one', 50, 'give up'))!;
    expect(better[0].text).toBe('best one');
    expect(better).toHaveLength(12);
    expect(picker.addCandidate(better, item('another', 60, 'give up'))).toBeUndefined();
  });
});
