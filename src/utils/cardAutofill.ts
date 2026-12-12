import type { AIService } from '../services/ai/types';

export interface CardSuggestion {
  translation: string;
  example: string;
  explanation: string;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function parseObject(response: string): any {
  try {
    return JSON.parse(response.slice(response.indexOf('{'), response.lastIndexOf('}') + 1));
  } catch {
    throw new Error('A IA respondeu em um formato inesperado. Tente de novo.');
  }
}

const toSuggestion = (item: any): CardSuggestion => ({
  translation: text(item.translation),
  example: text(item.example),
  explanation: text(item.explanation)
});

export function parseCardSuggestion(response: string): CardSuggestion {
  const suggestion = toSuggestion(parseObject(response));
  if (!suggestion.translation) throw new Error('A IA não devolveu a tradução. Tente de novo.');
  return suggestion;
}

/** Sugere tradução, frase de exemplo e dica para o termo em inglês de um card. */
export async function suggestCard(front: string, aiService: AIService): Promise<CardSuggestion> {
  const response = await aiService.generateContent({
    systemPrompt: 'Você cria flashcards de inglês para brasileiros.',
    messages: [{
      role: 'user',
      content: `Crie o conteúdo do flashcard para este termo ou frase em inglês: ${JSON.stringify(front.trim())}

Responda APENAS com um objeto JSON:
- "translation": tradução natural para o português do Brasil, curta. Se houver mais de um sentido comum, separe por " / ".
- "example": uma frase curta e natural em inglês que use o termo. Se o próprio termo já for uma frase completa, devolva uma string vazia.
- "explanation": dica de uso ou gramática em português do Brasil, com no máximo duas frases.`
    }],
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        translation: { type: 'STRING' },
        example: { type: 'STRING' },
        explanation: { type: 'STRING' }
      },
      required: ['translation', 'example', 'explanation']
    }
  });
  return parseCardSuggestion(response);
}

/** Um cartão da lista colada pelo usuário. */
export interface BulkCard {
  id: string;
  front: string;
  back: string;
  context: string;
  explanation: string;
  selected: boolean;
}

/** Frases por chamada: poucas o bastante para a resposta não ser cortada. */
export const BULK_CHUNK = 15;

/** Uma frase por linha. Aceita a tradução já pronta separada por tabulação, " = " ou " - ". */
export function parseBulkList(input: string): BulkCard[] {
  const seen = new Set<string>();
  const cards: BulkCard[] = [];
  for (const rawLine of input.split('\n')) {
    // Marcadores e numeração de listas coladas não fazem parte da frase
    const line = rawLine.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '');
    const match = line.match(/^(.+?)(?:\t+| = | [-–—] )(.+)$/);
    const front = match?.[1] ?? line;
    const back = match?.[2] ?? '';
    const key = front.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    cards.push({ id: crypto.randomUUID(), front: front.trim(), back: back.trim(), context: '', explanation: '', selected: true });
  }
  return cards;
}

/** Sugere o conteúdo de várias frases em uma chamada. Posições sem resposta válida voltam `null`. */
export async function suggestCards(fronts: string[], aiService: AIService): Promise<(CardSuggestion | null)[]> {
  const response = await aiService.generateContent({
    systemPrompt: 'Você cria flashcards de inglês para brasileiros.',
    messages: [{
      role: 'user',
      content: `Crie o conteúdo de um flashcard para cada termo ou frase em inglês desta lista numerada:
${fronts.map((front, i) => `${i + 1}. ${JSON.stringify(front)}`).join('\n')}

Responda APENAS com um objeto JSON com a lista "cards", um item por número:
- "number": o número do termo na lista.
- "translation": tradução natural para o português do Brasil, curta.
- "example": uma frase curta e natural em inglês que use o termo, ou string vazia se o termo já for uma frase completa.
- "explanation": dica de uso ou gramática em português do Brasil, em uma frase.`
    }],
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        cards: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              number: { type: 'INTEGER' },
              translation: { type: 'STRING' },
              example: { type: 'STRING' },
              explanation: { type: 'STRING' }
            },
            required: ['number', 'translation', 'example', 'explanation']
          }
        }
      },
      required: ['cards']
    }
  });

  const parsed = parseObject(response);
  const result: (CardSuggestion | null)[] = fronts.map(() => null);
  for (const item of Array.isArray(parsed.cards) ? parsed.cards : []) {
    const position = Number(item?.number) - 1;
    const suggestion = toSuggestion(item ?? {});
    if (position in result && suggestion.translation) result[position] = suggestion;
  }
  return result;
}
