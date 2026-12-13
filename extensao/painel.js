// Conta o tempo, guarda frases e mostra as metas do dia sobre a Netflix.
(() => {
  const { phraseKey, cleanSubtitle, minutesToday, phrasesToday, extendSegments, dayStart } = globalThis.MemorizeNucleo;
  const SAVE_MS = 10_000;
  /** Abrir um episódio por engano não é assistir. */
  const MIN_SESSION_MS = 60_000;
  const UNDO_MS = 8000; // menor que a espera do envio, em memorize.js
  const APP_URL = 'https://memorize-three.vercel.app';

  // ---- O que a extensão sabe ----
  let store = {};           // cópia do armazenamento: plan, session:*, phrase:*, media:*, title:*
  let player = {};          // última leitura da página
  let media;                // { title, kind, season, episode }
  let watching;             // sessão em andamento
  let before;               // leitura anterior, enquanto tocava
  let savedAt = 0;
  let cue;                  // fala na tela, ou a última: { text, start, end, ended, finish }
  let editing;              // fala que estava no campo quando o usuário começou a mexer no texto
  let audio = { on: false };
  const undone = new Set();
  let open = false;
  let notice;               // { text, until, undo? }; `undo` existe só quando uma frase foi guardada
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
  /** Anota quando cada fala entra e sai da tela, para recortar o áudio dela. */
  const followSubtitle = () => {
    if (!player.session) return;
    const text = otherLanguage() ? '' : readSubtitle();
    if (text === (cue && !cue.end ? cue.text : '')) return;
    closeCue();
    if (!text) return;
    cue = { text, start: Date.now() };
    cue.ended = new Promise(resolve => { cue.finish = resolve; });
  };
  const closeCue = () => {
    if (!cue || cue.end) return;
    cue.end = Date.now();
    cue.finish();
  };
  const subtitleNow = () => otherLanguage() ? '' : cue?.text ?? '';

  /** Folga do recorte: a legenda costuma entrar com a fala e sair um pouco antes do fim. */
  const BEFORE_MS = 250;
  const AFTER_MS = 400;
  const attachAudio = async (id, from) => {
    await from.ended;
    await new Promise(resolve => { setTimeout(resolve, AFTER_MS + 300); });
    const { dataUrl, error } = await chrome.runtime.sendMessage({
      target: 'gravador', type: 'cut', start: from.start - BEFORE_MS, end: from.end + AFTER_MS
    }) ?? {};
    if (error) console.warn('Memorize: áudio não recortado.', error);
    if (dataUrl && !undone.has(id)) await chrome.storage.local.set({ [`audio:${id}`]: { id, dataUrl } });
  };

  /** O usuário pode corrigir a frase, mas outra frase não leva o áudio desta fala. */
  const sameSpeech = (text, from) => {
    const words = new Set(phraseKey(from.text).split(' '));
    const typed = phraseKey(text).split(' ');
    return typed.filter(word => words.has(word)).length >= typed.length / 2;
  };

  const readSubtitle = () => {
    const lines = [...document.querySelectorAll('.player-timedtext-text-container')].map(e => e.innerText).join(' ');
    return cleanSubtitle(lines);
  };
  const otherLanguage = () => {
    const { language } = player.session ?? {};
    return !!language && !/^en\b/i.test(language);
  };

  const savePhrase = async (text, from) => {
    const { session } = player;
    if (!text || !session || !media) return;
    const id = crypto.randomUUID();
    const repeated = planNow()?.phraseKeys.includes(phraseKey(text)) || values('phrase:').some(p => phraseKey(p.text) === phraseKey(text));
    await put({ [`phrase:${id}`]: {
      id, text, media, at: Date.now(),
      scene: { url: `https://www.netflix.com/watch/${session.videoId}`, positionMs: Math.round(session.positionMs) }
    } });
    const withAudio = audio.on && !!from && from.start - BEFORE_MS > audio.since && sameSpeech(text, from);
    if (withAudio) attachAudio(id, from).catch(err => console.warn('Memorize: frase sem áudio.', err));
    say(repeated ? `Você já tinha guardado “${text}”. Entra neste episódio, mas não conta de novo.` : `Frase guardada${withAudio ? ' com o áudio' : ''}`, async () => {
      undone.add(id);
      delete store[`phrase:${id}`];
      await chrome.storage.local.remove([`phrase:${id}`, `audio:${id}`]);
    });
  };

  // ---- Tela ----
  const host = document.createElement('div');
  host.id = 'memorize-extensao';
  const root = host.attachShadow({ mode: 'open' });
  const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
  const icon = (path, size = 24, width = 2.2) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const ring = (size, width) => {
    const circle = `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - width / 2 - 1}" pathLength="100" stroke-width="${width}"`;
    return `<svg class="ring" aria-hidden="true" width="${size}" height="${size}">${circle}/>${circle} stroke-dasharray="100"/></svg>`;
  };
  root.innerHTML = `
<style>
  :host { position: fixed; top: 104px; right: 24px; pointer-events: none; z-index: 2147483647; font: 15px/1.45 system-ui, sans-serif; color: #171717; }
  * { box-sizing: border-box; } [hidden] { display: none !important; }
  p, h2, h3 { margin: 0; }
  button, input, textarea, select { font: inherit; }
  button { min-height: 44px; padding: 0 16px; border: 1px solid #d4d4d4; border-radius: 22px; background: #fff; color: inherit; font-weight: 600; cursor: pointer; }
  button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible { outline: 3px solid #62bdf0; outline-offset: 2px; }
  button:disabled { opacity: .5; cursor: default; }
  .main { border-color: #0a5c8f; background: #0a5c8f; color: #fff; }
  .wrap { display: flex; align-items: flex-start; gap: 12px; }
  .side { display: flex; flex-direction: column; align-items: flex-end; gap: 12px; max-height: calc(100vh - 128px); }
  .circles { display: flex; flex-direction: column; align-items: center; gap: 12px; transition: opacity .2s; }
  .circles.away { opacity: 0; } .circles.away button { pointer-events: none; }
  .item { position: relative; pointer-events: auto; }
  .circle { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: #0a5c8f; color: #fff; line-height: 1; box-shadow: 0 6px 18px #0006; }
  .circle:disabled { opacity: 1; background: #3d4c56; }
  .circle.count { width: 72px; height: 72px; background: #07141d; }
  .circle svg { display: block; } .circle > span { display: block; }
  .number { font-size: 24px; font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; } .number.long { font-size: 20px; }
  .unit { font-size: 12px; color: #d5e0e6; } .circle > :empty { display: none; } .number:empty ~ .paused-icon { transform: scale(1.75); }
  .ring { position: absolute; inset: 0; transform: rotate(-90deg); fill: none; stroke: #fff; } .count .ring { stroke: #62bdf0; } .count.paused .ring { stroke: #9fb0ba; }
  .ring :first-child { stroke: #ffffff47; } .ring :last-child { transition: stroke-dashoffset .4s; }
  .circle > .badge { position: absolute; right: -3px; top: -3px; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border: 2px solid #07141d; border-radius: 50%; background: #0a5c8f; }
  .tip { position: absolute; right: calc(100% + 12px); top: 50%; transform: translateY(-50%); padding: 9px 16px; border-radius: 22px; background: #07141d; color: #fff; font-weight: 600; white-space: nowrap; pointer-events: none; opacity: 0; transition: opacity .15s; }
  .item:hover .tip, .circle:focus-visible + .tip { opacity: 1; } .quiet .tip, .away .tip { display: none; }
  .notice { display: flex; align-items: center; gap: 12px; max-width: 400px; min-height: 52px; padding: 4px 4px 4px 18px; border-radius: 26px; background: #07141d; color: #fff; font-weight: 600; pointer-events: auto; flex-shrink: 0; }
  .notice button { border-color: #8fa3ae; border-radius: 22px; background: none; } .notice button[hidden] { display: none; } .notice:has(button[hidden]) { padding-right: 18px; }
  .panel[hidden] + .notice { margin-top: 86px; } /* ao lado do círculo de guardar */
  .panel { width: 344px; min-height: 0; flex-shrink: 1; overflow: auto; padding: 24px; border-radius: 28px; background: #fff; box-shadow: 0 16px 40px #0006; display: flex; flex-direction: column; gap: 16px; pointer-events: auto; }
  .panel > * { flex-shrink: 0; }
  .row { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
  .big { font-size: 40px; line-height: 1; font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
  .muted { color: #525252; } .small { font-size: 14px; }
  .bar { height: 8px; margin: 10px 0 6px; border-radius: 4px; background: #e5e5e5; overflow: hidden; } .bar i { display: block; height: 100%; border-radius: 4px; background: #0a5c8f; }
  form { display: flex; flex-direction: column; gap: 10px; } label { display: flex; flex-direction: column; gap: 4px; font-size: 14px; font-weight: 600; }
  input, textarea, select { width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid #a3a3a3; border-radius: 10px; background: #fff; color: inherit; font-size: 16px; font-weight: 400; } textarea { resize: vertical; }
</style>
<div class="wrap">
  <div class="side">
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
    <div class="audio"><h3 style="font-size:15px">Áudio original</h3><p class="small muted"></p><button type="button" style="margin-top:8px">Desligar áudio</button></div>
    <p class="waiting small muted" hidden></p>
    <button type="button" class="close">Fechar</button>
  </section>
  <div class="notice" role="status" hidden><span></span><button type="button">Desfazer</button></div>
  </div>
  <div class="circles">
    <div class="item"><button type="button" class="circle count">${ring(72, 5)}<span class="number"></span><span class="unit"></span><span class="paused-icon">${icon('M8 5v14M16 5v14', 16, 4)}</span><span class="badge">${icon(CHECK, 14)}</span></button><span class="tip"></span></div>
    <div class="item"><button type="button" class="circle quick">${ring(56, 4)}<span class="save-icon">${icon('M18 21l-6-4-6 4V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2zM12 7v6M9 10h6')}</span><span class="saved-icon">${icon(CHECK)}</span><span class="write-icon">${icon('M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4')}</span><span class="badge">${icon('M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4', 14)}</span></button><span class="tip"></span></div>
  </div>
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

  const setRing = (selector, part) => {
    const e = $(`${selector} .ring`);
    e.style.display = part === undefined ? 'none' : '';
    if (part !== undefined) e.lastElementChild.style.strokeDashoffset = 100 - Math.min(1, part) * 100;
  };
  const canSaveSubtitle = () => !!media && !!subtitleNow();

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
    $('.count').setAttribute('aria-expanded', String(open));
    $('.count').setAttribute('aria-label', `Memorize: ${summary}. ${open ? 'Fechar' : 'Abrir'} painel`);

    const total = Math.floor(minutes);
    const paused = idle ? !!plan?.paused : !session.playing;
    text('.number', !idle ? total < 60 ? String(total) : long(total) : paused ? '' : 'M');
    $('.number').classList.toggle('long', total >= 60);
    text('.unit', idle || paused || total >= 60 ? '' : 'min');
    $('.count').classList.toggle('paused', paused);
    $('.paused-icon').hidden = !paused;
    $('.count .badge').hidden = !won;
    setRing('.count', idle ? undefined : minutes / plan.minMinutes);
    const left = plan && Math.ceil(plan.minMinutes - minutes);
    text('.count + .tip', idle ? idle[0] : won ? 'O dia de hoje já conta' : `${left === 1 ? 'Falta' : 'Faltam'} ${long(left)} para o dia contar`);

    if (notice && now > notice.until) notice = undefined;
    $('.notice').hidden = !notice;
    if (notice) {
      text('.notice span', notice.text);
      $('.notice button').hidden = !notice.undo;
    }

    const subtitle = subtitleNow();
    const canSave = canSaveSubtitle();
    const saved = !!notice?.undo;
    const quickLabel = canSave || !plan ? 'Guardar frase' : 'Escrever frase';
    // Sem legenda para guardar, o círculo leva ao painel; sem desafio, o painel não tem onde escrever
    $('.quick').disabled = !canSave && !plan;
    $('.quick').setAttribute('aria-label', quickLabel);
    text('.quick + .tip', [quickLabel, goal > 0 && !idle && `${phrases} de ${goal}`].filter(Boolean).join(' · '));
    $('.saved-icon').hidden = !saved;
    $('.save-icon').hidden = saved || quickLabel !== 'Guardar frase';
    $('.write-icon').hidden = saved || quickLabel === 'Guardar frase';
    $('.quick .badge').hidden = !audio.on;
    setRing('.quick', idle || goal === 0 ? undefined : phrases / goal);

    // Somem junto com os controles da Netflix, para não ficar sobre a imagem
    $('.circles').classList.toggle('away', !open && !notice && session.playing && now - lastMove > 3000 && !root.querySelector(':focus-visible'));
    $('.circles').classList.toggle('quiet', open || !!notice);

    $('.panel').hidden = !open;
    if (!open) return;
    text('.state', idle ? 'Sem contagem' : session.playing ? '● Contando' : 'Pausado');
    $('.idle').hidden = !idle;
    $('.time').hidden = !!idle;
    if (idle) {
      text('.idle h3', idle[0]);
      text('.idle p', idle[1]);
    } else {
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

    $('.audio').hidden = !plan;
    $('.audio button').hidden = !audio.on;
    text('.audio p', audio.on ? 'Ligado. As frases da legenda vão com a voz do personagem.'
      : audio.failed ? 'Não foi possível ligar. Recarregue a página e clique de novo no ícone do Memorize na barra do navegador.'
      : 'Desligado. Para ligar, clique no ícone do Memorize na barra do navegador.');

    const waiting = values('phrase:').length;
    $('.waiting').hidden = waiting === 0;
    text('.waiting', `${count(waiting, 'frase espera', 'frases esperam')} o Memorize abrir neste navegador.`);
  }

  const askAudio = async type => {
    // Sem o gravador aberto ninguém responde
    const state = await chrome.runtime.sendMessage({ target: 'gravador', type }).catch(() => undefined);
    audio = { on: !!state?.on, since: state?.since };
    render();
  };
  const toggle = () => { open = !open; typing = false; render(); };
  $('.count').onclick = toggle;
  $('.close').onclick = toggle;
  $('.quick').onclick = () => {
    if (canSaveSubtitle()) return void savePhrase(subtitleNow(), cue);
    if (!open) toggle();
    textarea.focus();
  };
  $('.audio button').onclick = () => void askAudio('stop');
  $('.notice button').onclick = () => { const { undo } = notice; notice = undefined; void undo().then(render); };
  $('.app').onclick = () => window.open(store.appUrl ?? APP_URL, 'memorize');
  textarea.oninput = () => { if (!typing) editing = cue; typing = true; render(); };
  // Campo deixado em branco volta a acompanhar a legenda
  textarea.onblur = () => { typing &&= textarea.value.trim() !== ''; };
  $('form.phrase').onsubmit = event => {
    event.preventDefault();
    const value = textarea.value.replace(/\s+/g, ' ').trim();
    const from = typing ? editing : cue;
    typing = false;
    textarea.value = '';
    void savePhrase(value, from);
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
      if (key.startsWith('audio:')) continue;
      if (newValue === undefined) delete store[key];
      else store[key] = newValue;
    }
  });
  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message.type === 'clicked') {
      const wantsAudio = !!player.session && !!planNow() && !audio.on;
      // O primeiro clique liga o áudio e mostra o painel; os seguintes abrem e fecham
      if (!wantsAudio || !open) toggle();
      respond({ wantsAudio });
    }
    if (message.type === 'audio') {
      audio = { on: message.on, since: Date.now(), failed: message.failed };
      render();
    }
  });

  void askAudio('state');
  setInterval(followSubtitle, 100);

  void chrome.storage.local.get(null).then(saved => {
    store = Object.fromEntries(Object.entries(saved).filter(([key]) => !key.startsWith('audio:')));
    window.addEventListener('message', ({ source, origin, data }) => {
      if (source !== window || origin !== location.origin || data?.from !== 'memorize-page') return;
      // Extensão atualizada com a página aberta: este script ficou órfão
      if (!chrome.runtime?.id) return host.remove();
      if (data.session?.videoId !== player.session?.videoId) { closeCue(); cue = undefined; typing = false; }
      player = data;
      resolveMedia();
      track(Date.now());
      render();
    });
  });
})();
