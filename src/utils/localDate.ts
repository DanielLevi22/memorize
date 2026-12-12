/**
 * Datas de calendário ("YYYY-MM-DD") no fuso do usuário.
 *
 * `toISOString()` devolve a data em UTC: no Brasil o dia "virava" às 21h, adiantando cards
 * de amanhã e quebrando a sequência de estudos. Use sempre estas funções para vencimentos,
 * sequência e limites diários.
 */
export function toLocalDateStr(date: Date | number): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  const year = String(d.getFullYear()).padStart(4, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayLocalStr(): string {
  return toLocalDateStr(new Date());
}
