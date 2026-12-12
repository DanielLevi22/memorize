import type { AIService } from '../services/ai/types';

export interface CardSuggestion {
  translation: string;
  example: string;
  explanation: string;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export function parseCardSuggestion(response: string): CardSuggestion {
  let parsed: any;
  try {
    parsed = JSON.parse(response.slice(response.indexOf('{'), response.lastIndexOf('}') + 1));
  } catch {
    throw new Error('A IA respondeu em um formato inesperado. Tente de novo.');
  }
  const suggestion = {
    translation: text(parsed.translation),
    example: text(parsed.example),
    explanation: text(parsed.explanation)
  };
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
