import { db } from '../db/db';
import type { TextLine } from '../types';

/**
 * Altera as frases de um texto a partir do que está no banco agora, e não da lista que a
 * tela tem em mãos: a importação em segundo plano ou uma edição recém-salva pode ter
 * acrescentado frases que a tela ainda não mostra.
 */
export async function updateReadingLines(
  textId: string,
  change: (lines: TextLine[]) => TextLine[],
  options: { syncFullText?: boolean; touch?: boolean } = {}
) {
  await db.texts.where('id').equals(textId).modify(text => {
    text.lines = change([...text.lines]);
    if (options.syncFullText) {
      text.fullTextOriginal = text.lines.map(l => l.original).join(' ');
      text.fullTextTranslated = text.lines.map(l => l.translated).join(' ');
    }
    if (options.touch !== false) text.updatedAt = Date.now();
  });
}

/** Posição atual de uma frase: pelo id, ou pelo índice em textos antigos sem id. */
export const findLine = (lines: TextLine[], line: TextLine, fallbackIdx: number) =>
  line.id ? lines.findIndex(l => l.id === line.id) : fallbackIdx;

/** Troca os campos de uma frase, sem efeito se ela já foi apagada. */
export const patchLine = (lines: TextLine[], line: TextLine, fallbackIdx: number, patch: Partial<TextLine>) => {
  const at = findLine(lines, line, fallbackIdx);
  return lines.map((l, i) => (i === at ? { ...l, ...patch } : l));
};

/** Leva uma frase para a posição de outra. */
export const moveLine = (lines: TextLine[], from: number, to: number) => {
  if (from < 0 || to < 0 || from >= lines.length || to >= lines.length) return lines;
  const result = [...lines];
  const [moved] = result.splice(from, 1);
  result.splice(to, 0, moved);
  return result;
};
