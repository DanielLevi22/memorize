import { describe, expect, it } from 'vitest';
import type { TextResource } from '../types';
import { isReviewDone, pickDailyReading } from './todayPlan';
import type { CefrLevel } from './cefrLevelContent';

const text = (id: string, cefrLevel: CefrLevel, mastered: boolean[]) => ({
  id, title: id, cefrLevel, lines: mastered.map(m => ({ mastered: m })) as TextResource['lines']
});

describe('pickDailyReading', () => {
  it('prioriza a leitura já começada no nível', () => {
    const texts = [text('novo', 'A2', [false, false]), text('comecado', 'A2', [true, false])];
    expect(pickDailyReading(texts, 'A2')?.id).toBe('comecado');
  });

  it('ignora textos concluídos e avança de nível quando o atual acaba', () => {
    const texts = [text('a1', 'A1', [false]), text('feito', 'A2', [true]), text('b1', 'B1', [false])];
    expect(pickDailyReading(texts, 'A2')?.id).toBe('b1');
  });

  it('volta aos níveis anteriores se não há nada acima', () => {
    expect(pickDailyReading([text('a1', 'A1', [false])], 'C2')?.id).toBe('a1');
  });

  it('não sugere nada quando tudo foi lido', () => {
    expect(pickDailyReading([text('a1', 'A1', [true])], 'A1')).toBeUndefined();
  });
});

describe('isReviewDone', () => {
  it('conclui ao bater a meta ou zerar a fila', () => {
    expect(isReviewDone(20, 20, 50)).toBe(true);
    expect(isReviewDone(0, 20, 0)).toBe(true);
    expect(isReviewDone(5, 20, 3)).toBe(false);
  });
});
