/**
 * Lê o que outro app compartilhou com o Memorize (share_target do manifesto). O Chrome do Android
 * envia a seleção entre aspas seguida do link da página, e só a frase interessa à Mineração.
 */
export function parseSharedText(params: URLSearchParams): string | null {
  const text = (params.get('share_text') ?? '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["“”](.*)["“”]$/, '$1')
    .trim();
  return text || (params.get('share_title') ?? '').trim() || null;
}
