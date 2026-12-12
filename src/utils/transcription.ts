import type { TranscriptionLine } from '../types';
import type { AIService } from '../services/ai/types';
import { getLevenshteinDistance } from './srs';

/**
 * Idiomas oferecidos para o reconhecimento do ÁUDIO (o que está sendo cantado).
 * Não confundir com o idioma da tradução, que segue sempre em português do Brasil.
 *
 * `value` usa ISO-639-1, aceito tanto pelo Whisper (local, OpenAI e Groq) quanto pelo
 * parâmetro `language`. `promptName` é usado no prompt do Gemini, que recebe texto livre.
 */
export const AUDIO_LANGUAGES: { value: string; label: string; promptName: string }[] = [
  { value: 'en', label: 'Inglês', promptName: 'inglês' },
  { value: 'es', label: 'Espanhol', promptName: 'espanhol' },
  { value: 'pt', label: 'Português', promptName: 'português' },
  { value: 'fr', label: 'Francês', promptName: 'francês' },
  { value: 'it', label: 'Italiano', promptName: 'italiano' },
  { value: 'de', label: 'Alemão', promptName: 'alemão' },
  { value: 'ja', label: 'Japonês', promptName: 'japonês' },
  { value: 'ko', label: 'Coreano', promptName: 'coreano' },
  { value: 'zh', label: 'Chinês (Mandarim)', promptName: 'chinês mandarim' },
  { value: 'ru', label: 'Russo', promptName: 'russo' },
  { value: 'auto', label: 'Detectar automaticamente', promptName: '' }
];

/**
 * Modelos Whisper locais.
 *
 * Todos são variantes `_timestamped`: são as únicas exportadas com `output_attentions=True`,
 * e sem as cross-attentions o `return_timestamps: 'word'` falha com
 * "Model outputs must contain cross attentions to extract timestamps".
 */
export const LOCAL_WHISPER_MODELS: { value: string; label: string }[] = [
  { value: 'onnx-community/whisper-tiny_timestamped', label: 'Tiny (~75MB - Mais Rápido)' },
  { value: 'onnx-community/whisper-base_timestamped', label: 'Base (~140MB - Melhor Precisão)' },
  { value: 'onnx-community/whisper-small_timestamped', label: 'Small (~460MB - Alta Precisão)' },
  { value: 'onnx-community/whisper-medium_timestamped', label: 'Medium (~1.5GB - Altíssima Precisão)' },
  { value: 'onnx-community/whisper-large-v3-turbo_timestamped', label: 'Large v3 Turbo (~1.6GB - Extrema Precisão)' }
];

/** IDs antigos (sem cross-attentions) já gravados no localStorage → variante equivalente */
const LEGACY_WHISPER_MODEL_MAP: Record<string, string> = {
  'onnx-community/whisper-tiny': 'onnx-community/whisper-tiny_timestamped',
  'onnx-community/whisper-base': 'onnx-community/whisper-base_timestamped',
  'onnx-community/whisper-small': 'onnx-community/whisper-small_timestamped',
  'onnx-community/whisper-medium-ONNX': 'onnx-community/whisper-medium_timestamped',
  'onnx-community/whisper-large-v3-turbo': 'onnx-community/whisper-large-v3-turbo_timestamped'
};

export const normalizeWhisperModel = (modelId: string): string => {
  if (LEGACY_WHISPER_MODEL_MAP[modelId]) return LEGACY_WHISPER_MODEL_MAP[modelId];
  // Valor desconhecido (ou já migrado) só é aceito se existir na lista atual
  return LOCAL_WHISPER_MODELS.some(m => m.value === modelId)
    ? modelId
    : LOCAL_WHISPER_MODELS[0].value;
};

/** Como a tela acompanha e interrompe uma transcrição em andamento. */
export interface TranscriptionControl {
  isCancelled: () => boolean;
  getProgress: () => string;
  setProgress: (message: string) => void;
}

interface WhisperApiOptions {
  audioLanguage: string;
  control: TranscriptionControl;
}

export const fetchWithRetry = async (
  url: string,
  options: RequestInit,
  providerName: string,
  control: TranscriptionControl,
  maxRetries = 4
): Promise<Response> => {
  let attempt = 0;

  // Espera interrompível: aborta na hora se o usuário cancelar a transcrição
  const waitInterruptible = async (waitMs: number, buildMessage: (remainingSecs: number) => string) => {
    const startTime = Date.now();
    const originalProgress = control.getProgress() || 'Aguardando API...';
    while (Date.now() - startTime < waitMs) {
      if (control.isCancelled()) {
        throw new Error('CanceledByUser');
      }
      const remainingSecs = Math.max(0, Math.ceil((waitMs - (Date.now() - startTime)) / 1000));
      control.setProgress(buildMessage(remainingSecs));
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    control.setProgress(originalProgress);
  };

  while (true) {
    attempt++;
    if (control.isCancelled()) {
      throw new Error('CanceledByUser');
    }

    let response: Response;
    try {
      response = await fetch(url, options);
    } catch (networkErr) {
      // Falha de rede (offline, DNS, CORS): tenta de novo com backoff exponencial
      if (attempt > maxRetries) {
        throw new Error(
          `Falha de conexão com ${providerName} após ${maxRetries} tentativas. Verifique sua internet.`
        );
      }
      const backoffMs = Math.min(30000, 1000 * Math.pow(2, attempt - 1));
      await waitInterruptible(
        backoffMs,
        secs => `Falha de conexão com ${providerName}. Nova tentativa em ${secs}s (Tentativa ${attempt} de ${maxRetries})...`
      );
      continue;
    }

    // Erros transitórios do servidor também merecem retry
    if (response.status >= 500 && attempt <= maxRetries) {
      const backoffMs = Math.min(30000, 1000 * Math.pow(2, attempt - 1));
      await waitInterruptible(
        backoffMs,
        secs => `${providerName} indisponível (HTTP ${response.status}). Nova tentativa em ${secs}s (Tentativa ${attempt} de ${maxRetries})...`
      );
      continue;
    }

    if (response.status === 429 && attempt <= maxRetries) {
      let retryAfterMs = 3000; // default 3s

      const retryHeader = response.headers.get('retry-after');
      if (retryHeader) {
        const parsedSeconds = parseFloat(retryHeader);
        if (!isNaN(parsedSeconds)) {
          retryAfterMs = parsedSeconds * 1000;
        }
      } else {
        try {
          const clonedResponse = response.clone();
          const bodyText = await clonedResponse.text();
          let messageText = bodyText;
          try {
            const bodyJson = JSON.parse(bodyText);
            if (bodyJson.error?.message) {
              messageText = bodyJson.error.message;
            }
          } catch (_) {}

          const match = messageText.match(/try\s+again\s+in\s+([0-9]+(?:\.[0-9]+)?)\s*(ms|s|m|segs|segundos|minutes)?/i);
          if (match) {
            const value = parseFloat(match[1]);
            const unit = (match[2] || 's').toLowerCase();
            if (unit.startsWith('ms')) {
              retryAfterMs = value;
            } else if (unit.startsWith('m')) {
              retryAfterMs = value * 60 * 1000;
            } else {
              retryAfterMs = value * 1000;
            }
          }
        } catch (err) {
          console.warn("Falha ao analisar corpo de erro 429 para tempo de espera:", err);
        }
      }

      // Add 500ms safety buffer
      retryAfterMs += 500;

      await waitInterruptible(
        retryAfterMs,
        secs => `Limite de requisições excedido (${providerName}). Aguardando ${secs}s para tentar novamente (Tentativa ${attempt} de ${maxRetries})...`
      );
      continue;
    }

    return response;
  }
};

export const requestGeminiTranscription = async (
  audioBlob: Blob,
  apiKey: string,
  { audioLanguage, model, control }: { audioLanguage: string; model: string; control: TranscriptionControl }
): Promise<TranscriptionLine[]> => {
  const reader = new FileReader();
  const base64Promise = new Promise<string>((resolve) => {
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.readAsDataURL(audioBlob);
  });
  const base64Data = await base64Promise;

  const selectedLanguage = AUDIO_LANGUAGES.find(l => l.value === audioLanguage);
  const languageInstruction = selectedLanguage && selectedLanguage.value !== 'auto'
    ? `\nO áudio está em ${selectedLanguage.promptName}. Transcreva obrigatoriamente nesse idioma, sem traduzir o campo "text".\n`
    : '';

  const promptText = `
Você é uma IA especializada em transcrição de áudio e tradução pedagógica de idiomas.
Sua tarefa é transcrever o áudio fornecido e gerar a tradução de cada frase para fins de estudo de idiomas.
${languageInstruction}
ATENÇÃO REGRAS CRÍTICAS DE SEGURANÇA:
1. Se o áudio contiver apenas silêncio, ruídos ou música instrumental sem vocais falados/cantados, você deve retornar OBRIGATORIAMENTE o JSON com a lista vazia: {"lines": []}. Não invente palavras se não houver ninguém cantando ou falando.
2. NUNCA coloque exemplos deste prompt (como a frase "Hello, how are you?") no resultado, a menos que a pessoa no áudio esteja literalmente falando/cantando essa frase específica.
3. Não inclua metadados, introduções ou explicações. Retorne puramente o bloco JSON válido.

Sua resposta deve ser obrigatoriamente um objeto JSON com uma lista de "lines", onde cada linha possui:
1. "startTime": Tempo de início em segundos relativo ao trecho de áudio enviado (float).
2. "endTime": Tempo de fim em segundos relativo ao trecho de áudio enviado (float).
3. "text": Texto transcrito exatamente como cantado/falado (no idioma original do áudio).
4. "translation": Tradução fiel e fluida da linha para o português do Brasil.

O JSON deve seguir exatamente este formato:
{
  "lines": [
    { "startTime": 1.2, "endTime": 3.5, "text": "Texto transcrito original", "translation": "Tradução em português" }
  ]
}
Não adicione markdown fora do bloco JSON.
`;

  // A chave vai no cabeçalho, não na query string: query params vazam em logs de
  // servidor, histórico e cabeçalho Referer.
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const response = await fetchWithRetry(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: promptText },
          { inlineData: { mimeType: 'audio/wav', data: base64Data } }
        ]
      }],
      generationConfig: {
        responseMimeType: 'application/json'
      }
    })
  }, 'Gemini', control);

  if (!response.ok) {
    let errMsg = `API Gemini retornou status ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson.error?.message) {
        errMsg += `: ${errJson.error.message}`;
      }
    } catch (e) {}
    throw new Error(errMsg);
  }

  const data = await response.json();
  const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!textResponse) {
    throw new Error('Resposta vazia da API do Gemini.');
  }

  const parsed = JSON.parse(textResponse);
  return parsed.lines || [];
};

/**
 * Transcrição via API compatível com o endpoint de áudio da OpenAI (OpenAI e Groq).
 * As duas usam o mesmo contrato: multipart + `verbose_json` com `segments`.
 */
const requestWhisperCompatibleTranscription = async (
  audioBlob: Blob,
  apiKey: string,
  config: { url: string; model: string; providerName: string },
  { audioLanguage, control }: WhisperApiOptions
): Promise<TranscriptionLine[]> => {
  const formData = new FormData();
  formData.append('file', audioBlob, 'audio.wav');
  formData.append('model', config.model);
  formData.append('response_format', 'verbose_json');
  // Omitido em 'auto' para deixar a API detectar sozinha
  if (audioLanguage !== 'auto') {
    formData.append('language', audioLanguage);
  }

  const response = await fetchWithRetry(config.url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`
    },
    body: formData
  }, config.providerName, control);

  if (!response.ok) {
    let errMsg = `${config.providerName} retornou status ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson.error?.message) {
        errMsg += `: ${errJson.error.message}`;
      }
    } catch (e) {}
    throw new Error(errMsg);
  }

  const data = await response.json();
  return (data.segments || []).map((seg: any) => {
    const rawStart = (seg.start !== null && seg.start !== undefined) ? seg.start : 0;
    const rawEnd = (seg.end !== null && seg.end !== undefined) ? seg.end : rawStart + 3.0;
    return {
      id: crypto.randomUUID(),
      text: seg.text.trim(),
      startTime: parseFloat(Number(rawStart).toFixed(2)),
      endTime: parseFloat(Number(rawEnd).toFixed(2))
    };
  });
};

export const requestOpenaiWhisperTranscription = (audioBlob: Blob, apiKey: string, options: WhisperApiOptions): Promise<TranscriptionLine[]> =>
  requestWhisperCompatibleTranscription(audioBlob, apiKey, {
    url: 'https://api.openai.com/v1/audio/transcriptions',
    model: 'whisper-1',
    providerName: 'OpenAI Whisper'
  }, options);

export const requestGroqWhisperTranscription = (audioBlob: Blob, apiKey: string, options: WhisperApiOptions): Promise<TranscriptionLine[]> =>
  requestWhisperCompatibleTranscription(audioBlob, apiKey, {
    url: 'https://api.groq.com/openai/v1/audio/transcriptions',
    model: 'whisper-large-v3',
    providerName: 'Groq Whisper'
  }, options);

export const requestAiTranslationOnly = async (aiService: AIService, lines: TranscriptionLine[]): Promise<string[]> => {
  if (lines.length === 0) return [];
  
  const promptText = `
Você é um tradutor pedagógico de altíssima precisão.
Sua tarefa é traduzir a lista de frases fornecida para o português do Brasil.
Abaixo está o JSON contendo uma lista de strings em "texts" a traduzir.

Retorne obrigatoriamente um JSON no seguinte formato:
{
  "translations": [
    "Tradução da primeira frase",
    "Tradução da segunda frase"
  ]
}

NÃO invente explicações ou inclua outros campos. Retorne apenas o JSON válido.
JSON de entrada:
${JSON.stringify({ texts: lines.map(l => l.text) })}
`;

  const textResponse = await aiService.generateContent({
    systemPrompt: "Você é um tradutor pedagógico de altíssima precisão.",
    messages: [{ role: 'user', content: promptText }],
    responseMimeType: 'application/json'
  });

  const cleanJson = textResponse.replace(/```json/gi, '').replace(/```/gi, '').trim();
  const parsed = JSON.parse(cleanJson);
  return parsed.translations || [];
};

export const alignAndCorrectLines = (
  original: TranscriptionLine[],
  corrected: string[]
): TranscriptionLine[] => {
  if (corrected.length === original.length) {
    return original.map((l, idx) => ({
      ...l,
      text: corrected[idx].trim()
    }));
  }

  console.warn(`[AiAlign] Tamanho diferente: originais=${original.length}, corrigidos=${corrected.length}. Executando alinhamento inteligente...`);

  return original.map((line, idx) => {
    const origText = line.text.trim();
    if (!origText) return line;

    const windowSize = 8;
    const startIdx = Math.max(0, idx - windowSize);
    const endIdx = Math.min(corrected.length - 1, idx + windowSize);

    let bestMatchText = origText;
    let bestDist = Infinity;

    for (let cIdx = startIdx; cIdx <= endIdx; cIdx++) {
      const candidate = corrected[cIdx].trim();
      if (!candidate) continue;

      const dist = getLevenshteinDistance(origText.toLowerCase(), candidate.toLowerCase());
      if (dist < bestDist) {
        bestDist = dist;
        bestMatchText = candidate;
      }
    }

    const maxLen = Math.max(origText.length, bestMatchText.length);
    const normalizedDist = bestDist / (maxLen || 1);

    // Permite até 60% de diferença de caracteres para alinhar com a letra buscada
    if (normalizedDist < 0.6) {
      return {
        ...line,
        text: bestMatchText
      };
    }
    return line;
  });
};

export const requestAiOriginalAlignmentAndTranslation = async (
  aiService: AIService,
  lines: TranscriptionLine[],
  officialLyrics: string
): Promise<{ alignedLyrics: string[], translations: string[] }> => {
  if (lines.length === 0) return { alignedLyrics: [], translations: [] };

  const promptText = `
Você é um especialista em transcrição, tradução e inteligência artificial de altíssima precisão para músicas.

Sua tarefa consiste em duas etapas integradas:
1. ALINHAR as frases transcritas brutas (que contêm erros de áudio) para corresponderem EXATAMENTE à Letra Oficial de Referência fornecida abaixo.
2. TRADUZIR cada frase alinhada resultante de forma natural e coloquial para o português do Brasil.

Letra Oficial de Referência:
"""
${officialLyrics}
"""

Instruções obrigatórias:
- Mapeie cada frase transcrita de entrada ao trecho correspondente na Letra Oficial de Referência (cronologicamente).
- O array retornado "aligned_original_lyrics" DEVE ter exatamente o mesmo número de elementos do array de entrada "texts" (exatamente ${lines.length} itens). Cada elemento deve corresponder rigorosamente ao mesmo índice da entrada, servindo como uma substituição direta (1 para 1).
- O array retornado "translations" DEVE ter exatamente o mesmo número de elementos (exatamente ${lines.length} itens). Cada item deve ser a tradução em português do Brasil correspondente ao verso no mesmo índice.
- Se uma linha for apenas ruído ou vocalização avulsa, você pode mantê-la ou deixá-la em branco, mas mantenha o tamanho exato dos dois arrays.
- NÃO utilize ferramentas de busca, web query ou qualquer outro tipo de ferramenta. Apenas processe o texto fornecido.
- Retorne estritamente o JSON válido e nada mais.

Retorne obrigatoriamente um JSON no seguinte formato:
{
  "aligned_original_lyrics": [
    "Texto oficial correto da primeira linha",
    "Texto oficial correto da segunda linha"
  ],
  "translations": [
    "Tradução da primeira linha",
    "Tradução da segunda linha"
  ]
}

JSON de entrada:
${JSON.stringify({ texts: lines.map(l => l.text) })}
`;

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      aligned_original_lyrics: {
        type: 'ARRAY',
        items: { type: 'STRING' }
      },
      translations: {
        type: 'ARRAY',
        items: { type: 'STRING' }
      }
    },
    required: ['aligned_original_lyrics', 'translations']
  };

  const textResponse = await aiService.generateContent({
    systemPrompt: "Você é um especialista em transcrição, tradução e inteligência artificial de altíssima precisão para músicas.",
    messages: [{ role: 'user', content: promptText }],
    responseMimeType: 'application/json',
    responseSchema
  });

  const cleanJson = textResponse.replace(/```json/gi, '').replace(/```/gi, '').trim();
  const parsed = JSON.parse(cleanJson);
  return {
    alignedLyrics: parsed.aligned_original_lyrics || [],
    translations: parsed.translations || []
  };
};
