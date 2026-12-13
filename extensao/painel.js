// Conta o tempo, guarda frases e mostra as metas do dia sobre a Netflix.
(() => {
  const { phraseKey, cleanSubtitle, minutesToday, phrasesToday, extendSegments, dayStart } = globalThis.MemorizeNucleo;
  const SAVE_MS = 10_000;
  /** Abrir um episódio por engano não é assistir. */
  const MIN_SESSION_MS = 60_000;
  const UNDO_MS = 8000;
  const APP_URL = 'https://memorize-three.vercel.app';

  // ---- O que a extensão sabe ----
  let store = {};           // cópia do armazenamento: plan, session:*, phrase:*, media:*, title:*
  let player = {};          // última leitura da página
  let media;                // { title, kind, season, episode }
  let watching;             // sessão em andamento
  let before;               // leitura anterior, enquanto tocava
  let savedAt = 0;
  let subtitle = '';
  let open = false;
  let notice;               // { text, until, undo? }
  let lastMove = 0;
  let missingDay;           // dia em que a meta ainda faltava, para avisar só na passagem

  const values = prefix => Object.entries(store).filter(([key]) => key.startsWith(prefix)).map(([, value]) => value);
  const put = items => { Object.assign(store, items); return chrome.storage.local.set(items); };
  const planNow = () => store.plan?.active ? store.plan : undefined;
  const counting = () => !!planNow() && !store.plan.paused && Date.now() >= store.plan.startAt;
  const sessionsHere = () => watching ? [...values('session:').filter(s => s.id !== watching.id), watching] : values('session:');

  // ---- Tempo ----
  const totalMs = segments => segments.reduce((sum, s) => sum + s.end - s.start, 0);

  const saveSession = () => {
    savedAt = Date.now();
    if (!watching || totalMs(watching.segments) < MIN_SESSION_MS) return;
    // Sem o nome o tempo vale do mesmo jeito; quando ele for informado, o registro é corrigido
    Object.assign(watching, media ?? { kind: 'movie', title: 'Netflix' }, { updatedAt: savedAt });
    void put({ [`session:${watching.id}`]: structuredClone(watching) });
  };

  const track = now => {
    const { session } = player;
    if (watching && watching.videoId !== session?.videoId) {
      saveSession();
      watching = undefined;
      before = undefined;
    }
    if (!session) return;
    const playing = session.playing && counting();
    if (playing && before) {
      watching ??= { id: crypto.randomUUID(), videoId: session.videoId, place: 'computer', source: 'extension', segments: [], createdAt: now };
      extendSegments(watching.segments, before, now, session.positionMs);
    }
    const stopped = before && !playing;
    before = playing ? { at: now, positionMs: session.positionMs } : undefined;
    if (stopped || (watching && now - savedAt > SAVE_MS)) saveSession();
  };

  // ---- Série e episódio ----
  const resolveMedia = () => {
    const { session, media: found } = player;
    if (!session) { media = undefined; return; }
    const typed = store[`media:${session.videoId}`];
    if (typed) { media = typed; return; }
    if (!found) { media = undefined; return; }
    const { showId, ...info } = found;
    // A Netflix traduz os títulos conforme o idioma. Vale o primeiro nome visto, senão a série viraria duas pastas
    if (!store[`title:${showId}`]) void put({ [`title:${showId}`]: info.title });
    media = { ...info, title: store[`title:${showId}`] };
  };
  const mediaText = m => m.kind === 'series' ? `${m.title}, T${m.season} E${m.episode}` : m.title;

  // ---- Frases ----
  const readSubtitle = () => {
    const lines = [...document.querySelectorAll('.player-timedtext-text-container')].map(e => e.innerText).join(' ');
    return cleanSubtitle(lines);
  };
  const otherLanguage = () => {
    const { language } = player.session ?? {};
    return !!language && !/^en\b/i.test(language);
  };

  const savePhrase = async text => {
    const { session } = player;
    if (!text || !session || !media) return;
    const id = crypto.randomUUID();
    const repeated = planNow()?.phraseKeys.includes(phraseKey(text)) || values('phrase:').some(p => phraseKey(p.text) === phraseKey(text));
    await put({ [`phrase:${id}`]: {
      id, text, media, at: Date.now(),
      scene: { url: `https://www.netflix.com/watch/${session.videoId}`, positionMs: Math.round(session.positionMs) }
    } });
    say(repeated ? `Você já tinha guardado “${text}”. Entra neste episódio, mas não conta de novo.` : `Guardada: “${text}”`, async () => {
      delete store[`phrase:${id}`];
      await chrome.storage.local.remove(`phrase:${id}`);
    });
  };

  // ---- Tela ----
  const host = document.createElement('div');
  host.id = 'memorize-extensao';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
  :host { position: fixed; top: 72px; right: 16px; z-index: 2147483647; font: 15px/1.45 system-ui, sans-serif; color: #171717; }
  * { box-sizing: border-box; } [hidden] { display: none !important; }
  p, h2, h3 { margin: 0; }
  button, input, textarea, select { font: inherit; }
  button { min-height: 44px; padding: 0 16px; border: 1px solid #d4d4d4; border-radius: 12px; background: #fff; color: inherit; font-weight: 600; cursor: pointer; }
  button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible { outline: 3px solid #62bdf0; outline-offset: 2px; }
  button:disabled { opacity: .5; cursor: default; }
  .main { border-color: #0a5c8f; background: #0a5c8f; color: #fff; }
  .wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 12px; max-height: calc(100vh - 96px); }
  .pill, .notice { flex-shrink: 0; }
  .pill { display: flex; gap: 8px; padding: 6px; border-radius: 16px; background: #07141de6; transition: opacity .2s; }
  .pill.away { opacity: 0; pointer-events: none; }
  .pill button { border-color: transparent; } .pill .count { background: none; color: #fff; font-variant-numeric: tabular-nums; }
  .notice { display: flex; align-items: center; gap: 12px; max-width: 344px; padding: 12px 16px; border-radius: 14px; background: #07141d; color: #fff; overflow-wrap: anywhere; }
  .notice button { border-color: #ffffff66; background: none; }
  .panel { width: 344px; min-height: 0; flex-shrink: 1; overflow: auto; padding: 20px; border-radius: 18px; background: #fff; box-shadow: 0 16px 40px #0006; display: flex; flex-direction: column; gap: 16px; }
  .panel > * { flex-shrink: 0; }
  .row { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
  .big { font-size: 40px; line-height: 1; font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
  .muted { color: #525252; } .small { font-size: 14px; }
  .bar { height: 8px; margin: 10px 0 6px; border-radius: 4px; background: #e5e5e5; overflow: hidden; } .bar i { display: block; height: 100%; border-radius: 4px; background: #0a5c8f; }
  form { display: flex; flex-direction: column; gap: 10px; } label { display: flex; flex-direction: column; gap: 4px; font-size: 14px; font-weight: 600; }
  input, textarea, select { width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid #a3a3a3; border-radius: 10px; background: #fff; color: inherit; font-size: 16px; font-weight: 400; } textarea { resize: vertical; }
</style>
<div class="wrap">
  <div class="pill"><button type="button" class="count"></button><button type="button" class="main quick">Guardar frase</button></div>
  <div class="notice" role="status" hidden><span></span><button type="button">Desfazer</button></div>
  <section class="panel" aria-label="Memorize" hidden>
    <div class="row"><h2 style="font-size:16px">Memorize</h2><span class="state small"></span></div>
    <div class="idle" hidden><h3></h3><p class="muted"></p><button type="button" class="main app" style="margin-top:12px">Abrir o Memorize</button></div>
    <div class="time"><p class="big"></p><div class="bar"><i></i></div><p class="small muted"></p></div>
    <form class="media" hidden>
      <h3 style="font-size:15px">O que você está assistindo?</h3>
      <p class="small muted">O tempo já está contando. A Netflix não informou o nome.</p>
      <label>Série ou filme <input name="title" required maxlength="120" autocomplete="off"></label>
      <label>Tipo <select name="kind"><option value="series">Série</option><option value="movie">Filme</option></select></label>
      <div class="row episode"><label>Temporada <input name="season" type="number" min="1" max="99" value="1"></label><label>Episódio <input name="episode" type="number" min="1" max="999" value="1"></label></div>
      <button class="main">Usar neste vídeo</button>
    </form>
    <form class="phrase">
      <div class="goal"><div class="row"><h3 style="font-size:15px">Frases de hoje</h3><strong></strong></div><div class="bar"><i></i></div><p class="small muted"></p></div>
      <label>Frase <textarea rows="3" maxlength="500" placeholder="Escreva como ouviu"></textarea></label>
      <p class="hint small muted"></p>
      <button class="main">Guardar frase</button>
    </form>
    <p class="waiting small muted" hidden></p>
    <button type="button" class="close">Fechar</button>
  </section>
</div>`;
  const $ = selector => root.querySelector(selector);
  const text = (selector, value) => { const e = $(selector); if (e.textContent !== value) e.textContent = value; };

  const textarea = $('textarea');
  let typing = false; // o usuário mexeu no texto; a legenda nova não pode apagar

  // Em tela cheia só aparece o que está dentro do elemento ampliado
  const place = () => {
    const parent = document.fullscreenElement ?? document.body;
    if (parent && host.parentNode !== parent) parent.append(host);
  };

  function say(message, undo) {
    notice = { text: message, until: Date.now() + UNDO_MS, undo };
    render();
  }

  const clock = minutes => `${Math.floor(minutes)}:${String(Math.floor(minutes * 60) % 60).padStart(2, '0')}`;
  const long = minutes => {
    const total = Math.floor(minutes);
    return total < 60 ? `${total} min` : `${Math.floor(total / 60)}h${total % 60 ? String(total % 60).padStart(2, '0') : ''}`;
  };
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  const idleMessage = () => {
    if (!store.plan) return ['Falta ligar ao Memorize', 'Abra o Memorize neste navegador uma vez, e suas metas aparecem aqui.'];
    if (!store.plan.active) return ['Nenhum desafio', 'Crie um no Memorize e suas metas aparecem aqui.'];
    if (store.plan.paused) return ['Desafio em pausa', 'Você pausou o desafio, e nada é contado. Só você pode retomar.'];
    if (Date.now() < store.plan.startAt) return ['O desafio ainda não começou', 'O tempo passa a contar na data de início.'];
    return undefined;
  };

  let lastBadge;
  const setBadge = value => {
    if (value === lastBadge) return;
    lastBadge = value;
    chrome.runtime.sendMessage({ type: 'badge', text: value }).catch(() => {});
  };

  function render() {
    const now = Date.now();
    const { session } = player;
    host.hidden = !session;
    if (!session) return setBadge('');
    place();

    const idle = idleMessage();
    const plan = planNow();
    const minutes = plan ? minutesToday(plan, sessionsHere(), now) : 0;
    const phrases = plan ? phrasesToday(plan, values('phrase:'), now) : 0;
    const won = !idle && minutes >= plan.minMinutes;
    const goal = plan?.phrasesPerDay ?? 0;
    const justWon = won && missingDay === dayStart(now);
    missingDay = idle || won ? undefined : dayStart(now);
    if (justWon) notice = { text: `Meta de ${long(plan.minMinutes)} concluída. O dia de hoje já conta.`, until: now + UNDO_MS };

    setBadge(idle ? '' : String(Math.floor(minutes)));
    const summary = idle ? idle[0] : [long(minutes), goal > 0 && `${phrases} de ${goal} frases`].filter(Boolean).join(' · ');
    text('.count', summary);
    $('.count').setAttribute('aria-expanded', String(open));
    $('.count').setAttribute('aria-label', `Memorize: ${summary}. ${open ? 'Fechar' : 'Abrir'} painel`);
    // Some junto com os controles da Netflix, para não ficar sobre a imagem
    $('.pill').classList.toggle('away', !open && session.playing && now - lastMove > 3000 && !root.activeElement);

    if (notice && now > notice.until) notice = undefined;
    $('.notice').hidden = !notice;
    if (notice) {
      text('.notice span', notice.text);
      $('.notice button').hidden = !notice.undo;
    }

    const canSave = !!media && !otherLanguage();
    $('.quick').hidden = open;
    $('.quick').disabled = !canSave || !subtitle;

    $('.panel').hidden = !open;
    if (!open) return;
    text('.state', idle ? 'Sem contagem' : session.playing ? '● Contando' : 'Pausado');
    $('.idle').hidden = !idle;
    $('.time').hidden = !!idle;
    if (idle) {
      text('.idle h3', idle[0]);
      text('.idle p', idle[1]);
    } else {
      const left = Math.ceil(plan.minMinutes - minutes);
      text('.time .big', won ? long(minutes) : clock(minutes));
      $('.time i').style.width = `${Math.min(100, minutes / plan.minMinutes * 100)}%`;
      text('.time p.muted', won
        ? minutes - plan.minMinutes >= 1 ? `O dia já vale. Você passou ${long(minutes - plan.minMinutes)} da meta.` : 'O dia já vale.'
        : session.playing ? `Faltam ${long(left)} para o dia contar.` : 'Volta a contar quando o vídeo tocar.');
    }

    $('form.media').hidden = !!idle || !!media || !player.mediaFailed;
    $('form.phrase').hidden = !plan;
    $('.goal').hidden = goal === 0 || !!idle;
    if (goal > 0) {
      text('.goal strong', `${phrases} de ${goal}`);
      $('.goal i').style.width = `${Math.min(100, phrases / goal * 100)}%`;
      text('.goal p', phrases < goal ? `${goal - phrases === 1 ? 'Falta' : 'Faltam'} ${goal - phrases} para minerar.` : 'Concluídas. As próximas somam no total.');
    }
    if (!typing && !otherLanguage() && textarea.value !== subtitle) textarea.value = subtitle;
    text('.hint', !media ? 'Falta saber qual é o vídeo para guardar a frase.'
      : otherLanguage() ? 'A legenda não está em inglês. Troque a legenda ou escreva a frase.'
      : `Vai junto: ${mediaText(media)}, aos ${Math.floor(session.positionMs / 60_000)} min.`);
    $('form.phrase button').disabled = !media || !textarea.value.trim();

    const waiting = values('phrase:').length;
    $('.waiting').hidden = waiting === 0;
    text('.waiting', `${count(waiting, 'frase espera', 'frases esperam')} o Memorize abrir neste navegador.`);
  }

  const toggle = () => { open = !open; typing = false; render(); };
  $('.count').onclick = toggle;
  $('.close').onclick = toggle;
  $('.quick').onclick = () => void savePhrase(subtitle);
  $('.notice button').onclick = () => { const { undo } = notice; notice = undefined; void undo().then(render); };
  $('.app').onclick = () => window.open(store.appUrl ?? APP_URL, 'memorize');
  textarea.oninput = () => { typing = true; render(); };
  // Campo deixado em branco volta a acompanhar a legenda
  textarea.onblur = () => { typing &&= textarea.value.trim() !== ''; };
  $('form.phrase').onsubmit = event => {
    event.preventDefault();
    const value = textarea.value.replace(/\s+/g, ' ').trim();
    typing = false;
    textarea.value = '';
    void savePhrase(value);
  };
  $('select').onchange = ({ target }) => { $('.episode').hidden = target.value === 'movie'; };
  $('form.media').onsubmit = event => {
    event.preventDefault();
    const form = new FormData(event.target);
    const title = form.get('title').trim();
    if (!title || !player.session) return;
    const value = form.get('kind') === 'series'
      ? { kind: 'series', title, season: Number(form.get('season')) || 1, episode: Number(form.get('episode')) || 1 }
      : { kind: 'movie', title };
    void put({ [`media:${player.session.videoId}`]: value });
    resolveMedia();
    render();
  };

  // A Netflix usa letras e cliques como atalhos. Este script carrega antes dela e segura os que são do painel
  for (const type of ['keydown', 'keyup', 'keypress']) {
    window.addEventListener(type, e => { if (e.composedPath().includes(host)) e.stopImmediatePropagation(); }, true);
  }
  for (const type of ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel']) {
    host.addEventListener(type, e => e.stopPropagation());
  }
  window.addEventListener('mousemove', () => { lastMove = Date.now(); }, { passive: true, capture: true });
  window.addEventListener('pagehide', saveSession);
  document.addEventListener('fullscreenchange', render);

  chrome.storage.onChanged.addListener(changes => {
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (newValue === undefined) delete store[key];
      else store[key] = newValue;
    }
  });
  chrome.runtime.onMessage.addListener(({ type }) => { if (type === 'toggle') toggle(); });

  void chrome.storage.local.get(null).then(saved => {
    store = saved;
    window.addEventListener('message', ({ source, origin, data }) => {
      if (source !== window || origin !== location.origin || data?.from !== 'memorize-page') return;
      // Extensão atualizada com a página aberta: este script ficou órfão
      if (!chrome.runtime?.id) return host.remove();
      if (data.session?.videoId !== player.session?.videoId) { subtitle = ''; typing = false; }
      player = data;
      resolveMedia();
      track(Date.now());
      // A fala some da tela antes de dar tempo de clicar, então vale a última
      subtitle = (!otherLanguage() && readSubtitle()) || (otherLanguage() ? '' : subtitle);
      render();
    });
  });
})();
