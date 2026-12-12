import DOMPurify from 'dompurify';

/**
 * Limpa o HTML de um card antes de exibi-lo.
 *
 * Cards vêm de baralhos importados e de IA. Sem isto, um baralho malicioso executaria código na
 * página e leria as chaves de API guardadas no navegador. A formatação do Anki é mantida.
 */
export function sanitizeHtml(html: string | undefined | null): string {
  if (!html) return '';
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select']
  });
}

/** Escapa texto puro que será exibido como HTML em um card. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
