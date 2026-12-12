export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export interface GeminiModelOption {
  id: string;
  label: string;
  /** Família Flash: a que costuma ter cota gratuita. */
  isFlash: boolean;
}

/** Variantes que aceitam generateContent mas não servem para gerar texto. */
const NON_TEXT_MODEL = /tts|image|audio|live|embedding|robotics|computer-use/i;

const cacheByKey = new Map<string, Promise<GeminiModelOption[]>>();

export function parseGeminiModels(models: any[]): GeminiModelOption[] {
  return models
    .filter((m) => m?.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => {
      const id = String(m.name || '').replace(/^models\//, '');
      return { id, label: m.displayName || id, isFlash: /flash/i.test(id) };
    })
    .filter((m) => m.id.startsWith('gemini-') && !NON_TEXT_MODEL.test(m.id))
    .sort((a, b) => b.id.localeCompare(a.id, 'en', { numeric: true }));
}

/** Lista os modelos de texto que a chave do usuário enxerga (consulta sem custo). */
export function listGeminiModels(apiKey: string): Promise<GeminiModelOption[]> {
  const key = apiKey.trim();
  const cached = cacheByKey.get(key);
  if (cached) return cached;

  const request = fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
    headers: { 'x-goog-api-key': key },
  }).then(async (response) => {
    if (!response.ok) throw new Error(`Não foi possível listar os modelos do Gemini (código ${response.status})`);
    return parseGeminiModels((await response.json()).models || []);
  });
  cacheByKey.set(key, request);
  // Falha não fica em cache: a próxima abertura tenta de novo
  request.catch(() => cacheByKey.delete(key));
  return request;
}
