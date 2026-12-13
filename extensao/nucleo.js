// Contas da extensão, sem tela nem armazenamento, para poderem ser testadas.
globalThis.MemorizeNucleo = (() => {
  /** Igual a `phraseKey` do app: as duas pontas precisam concordar sobre o que é frase repetida. */
  const phraseKey = text =>
    text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ').trim();

  /** Tira da legenda o que não é fala: sons entre colchetes, música e travessões de diálogo. */
  const cleanSubtitle = text => text
    .replace(/\[[^\]]*\]|\([^)]*\)|[♪♫]/g, ' ')
    .replace(/(^|\s)[-–—]\s*(?=\S)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  const dayStart = now => new Date(now).setHours(0, 0, 0, 0);

  /** Minutos de hoje, contando uma vez só o que estiver no app e na extensão ao mesmo tempo. */
  const minutesToday = (plan, sessions, now) => {
    const from = Math.max(dayStart(now), plan.startAt);
    const segments = [...plan.segments, ...sessions.flatMap(s => s.segments)]
      .map(s => ({ start: Math.max(s.start, from), end: Math.min(s.end, now) }))
      .filter(s => s.end > s.start)
      .sort((a, b) => a.start - b.start);
    let total = 0;
    let until = 0;
    for (const { start, end } of segments) {
      total += Math.max(0, end - Math.max(start, until));
      until = Math.max(until, end);
    }
    return total / 60_000 + (plan.dayStart === dayStart(now) ? plan.manualMinutes : 0);
  };

  /** Frases de hoje: as que o app já tem e as que ainda esperam envio, sem repetir. */
  const phrasesToday = (plan, phrases, now) => {
    const known = new Set(plan.phraseKeys);
    for (const p of phrases) if (p.at >= dayStart(now) && p.at >= plan.startAt) known.add(phraseKey(p.text));
    return known.size - plan.phraseKeys.length + (plan.dayStart === dayStart(now) ? plan.phrasesToday : 0);
  };

  /**
   * Soma à sessão o tempo entre duas leituras do player. Intervalo longo só conta quando o vídeo andou
   * junto: pode ser a aba em segundo plano, ou o computador que dormiu.
   */
  const extendSegments = (segments, before, now, positionMs) => {
    const elapsed = now - before.at;
    const moved = positionMs - before.positionMs;
    if (elapsed <= 0 || (elapsed > 3000 && (moved < elapsed * 0.4 || moved > elapsed * 2.2))) return;
    const last = segments.at(-1);
    if (last && before.at - last.end < 3000) last.end = now;
    else segments.push({ start: before.at, end: now });
  };

  return { phraseKey, cleanSubtitle, minutesToday, phrasesToday, extendSegments, dayStart };
})();
