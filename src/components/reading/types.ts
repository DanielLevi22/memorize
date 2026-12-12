/** Rascunho de um cartão criado a partir de uma linha da leitura. */
export interface DraftCard {
  id: string; // Temporary UI id
  originalLineIdx: number;
  field0: string; // Frente ou Cloze
  field1: string; // Verso ou Extra
  field2: string; // Gatilho Inverso (para optional_reversed)
  explanation?: string; // Dica gramatical
}
