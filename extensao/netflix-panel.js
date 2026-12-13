// Painel de teste: mostra o que a extensão conseguiu ler e gera um texto para copiar.
(() => {
  const host = document.createElement('div');
  host.id = 'memorize-teste';
  host.style.cssText = 'position:fixed;top:72px;right:16px;z-index:2147483647';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      section { width: 320px; padding: 16px; border-radius: 16px; background: #07141d; color: #fff; font: 14px/1.45 system-ui, sans-serif; }
      h2 { margin: 0 0 8px; font-size: 16px; } ul { margin: 0 0 12px; padding: 0; list-style: none; } li { padding: 3px 0; overflow-wrap: anywhere; }
      div { display: flex; flex-wrap: wrap; gap: 8px; }
      button { min-height: 36px; padding: 0 12px; border: 1px solid #ffffff55; border-radius: 10px; background: none; color: inherit; font: inherit; cursor: pointer; }
    </style>
    <section aria-label="Teste do Memorize">
      <h2>Teste do Memorize</h2><ul></ul>
      <div><button id="back">Voltar 10 s</button><button id="link">Testar link com minuto</button><button id="copy">Copiar resultado</button></div>
    </section>`;
  // Em tela cheia só aparece o que está dentro do elemento ampliado
  const place = () => (document.fullscreenElement ?? document.body).append(host);
  document.addEventListener('fullscreenchange', place);

  const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  const subtitleNow = () => {
    const box = document.querySelector('.player-timedtext');
    return box && [...box.querySelectorAll('.player-timedtext-text-container')].map(e => e.innerText.trim()).join(' ').replace(/\s+/g, ' ').trim();
  };

  let last = {};
  let subtitle = '';
  let watchedMs = 0;
  let playingSince = 0;
  let seek; // { from, result }
  let link; // { asked, result }
  let goals;
  let savedAt = 0;

  const results = () => {
    const { session, media, mediaError } = last;
    const name = media && (media.kind === 'series' ? `${media.title}, T${media.season} E${media.episode} (${media.episodeTitle})` : `${media.title} (filme)`);
    return [
      ['Player', session ? `${session.playing ? 'tocando' : 'pausado'} em ${clock(session.positionMs)}` : null],
      ['Série e episódio', name ?? (mediaError ? `falhou: ${mediaError}` : null), !!name],
      ['Legenda', subtitle || null],
      ['Tempo contado', session ? clock(watchedMs) : null],
      ['Voltar 10 s', seek?.result ?? null, seek?.ok],
      ['Link com minuto', link?.result ?? null, link?.ok],
      ['Metas do Memorize', goals ?? null]
    ].map(([label, text, ok = text !== null]) => ({ label, text: text ?? 'ainda não', ok: !!ok }));
  };

  const render = () => {
    if (!location.pathname.startsWith('/watch/')) return host.remove();
    if (!host.isConnected) place();
    root.querySelector('ul').replaceChildren(...results().map(({ label, text, ok }) => {
      const item = document.createElement('li');
      item.textContent = `${ok ? '✓' : '·'} ${label}: ${text}`;
      return item;
    }));
  };

  window.addEventListener('message', ({ source, data }) => {
    if (source !== window || data?.memorize !== 'player') return;
    last = data;
    const now = Date.now();
    const { session } = data;
    // Relógio real, para o vídeo acelerado não render mais tempo; a trava evita contar o computador suspenso
    if (playingSince) watchedMs += Math.min(2000, now - playingSince);
    playingSince = session?.playing ? now : 0;
    subtitle = subtitleNow() || subtitle;

    if (session && seek && !seek.result) {
      if (session.positionMs < seek.from - 5000) Object.assign(seek, { ok: true, result: `funcionou, foi para ${clock(session.positionMs)}` });
      else if (now - seek.at > 5000) seek.result = 'a posição não mudou';
    }
    if (session?.playing && link && !link.result) {
      link.ok = Math.abs(session.positionMs - link.asked) < 20_000;
      link.result = `pedido ${clock(link.asked)}, abriu em ${clock(session.positionMs)}`;
    }
    if (session && data.media && now - savedAt > 2000) {
      savedAt = now;
      void chrome.storage.local.set({ watching: { ...data.media, videoId: session.videoId, positionMs: session.positionMs, watchedMs, at: now } });
    }
    render();
  });

  root.getElementById('back').onclick = () => {
    const from = last.session?.positionMs;
    if (from === undefined) return;
    seek = { from, at: Date.now() };
    window.postMessage({ memorize: 'seek', positionMs: Math.max(0, from - 10_000) }, location.origin);
  };
  root.getElementById('link').onclick = async () => {
    if (!last.session) return;
    // Longe de onde está, para não confundir com o "continuar assistindo" da Netflix
    const { positionMs, videoId } = last.session;
    const asked = positionMs > 300_000 ? 120_000 : 600_000;
    await chrome.storage.local.set({ linkTest: { asked, videoId, at: Date.now() } });
    location.assign(`/watch/${videoId}?t=${asked / 1000}`);
  };
  root.getElementById('copy').onclick = async ({ target }) => {
    await navigator.clipboard.writeText(results().map(({ label, text, ok }) => `${ok ? '✓' : '·'} ${label}: ${text}`).join('\n'));
    target.textContent = 'Copiado';
  };

  void chrome.storage.local.get(['linkTest', 'goals']).then(saved => {
    goals = saved.goals;
    if (saved.linkTest && Date.now() - saved.linkTest.at < 120_000 && location.search.includes('t=')) link = { asked: saved.linkTest.asked };
    void chrome.storage.local.remove('linkTest');
  });
  chrome.storage.onChanged.addListener(changes => { if (changes.goals) goals = changes.goals.newValue; });
})();
