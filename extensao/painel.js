// Conta o tempo, guarda frases e mostra as metas do dia sobre a Netflix.
(() => {
  const { phraseKey, cleanSubtitle, minutesToday, phrasesToday, extendSegments, dayStart } = globalThis.MemorizeNucleo;
  const { rate, prepareKnown, addCandidate, SHOWN } = globalThis.MemorizeEscolha;
  const SAVE_MS = 10_000;
  /** Abrir um episódio por engano não é assistir. */
  const MIN_SESSION_MS = 60_000;
  /** O botão fica verde só por um instante, para não parecer travado enquanto o aviso está na tela. */
  const SAVED_MS = 1200;
  const UNDO_MS = 8000; // menor que a espera do envio, em memorize.js
  const OFFER_MS = 20_000;
  /** Os créditos não têm fala, e o próximo episódio começa antes do último segundo. */
  const ENDING_MS = 60_000;
  const KEEP_POOL_MS = 7 * 24 * 3600_000;
  const APP_URL = 'https://memorize-three.vercel.app';

  // ---- O que a extensão sabe ----
  let store = {};           // cópia do armazenamento: plan, known, auto, sound, session:*, phrase:*, pool:*, media:*, title:*
  let player = {};          // última leitura da página
  let media;                // { title, kind, season, episode }
  let watching;             // sessão em andamento
  let before;               // leitura anterior, enquanto tocava
  let savedAt = 0;
  let cue;                  // fala na tela, ou a última: { text, start, end, ended, finish, saved }
  let editing;              // fala que estava no campo quando o usuário começou a mexer no texto
  let audio = { on: false };
  let audioHint = true;     // explica uma vez por página como ligar o áudio, menos a quem acabou de desligar
  const undone = new Set();
  let open = false;
  let notice;               // { text, until, undo? }; `undo` existe só quando uma frase foi guardada; `offer` abre a escolha
  let greenUntil = 0;
  let lastMove = 0;
  // Para cada meta, o dia em que ela ainda faltava e o dia em que já foi avisada: o aviso é um só, na passagem
  const goals = { time: {}, phrases: {} };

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
    consider(cue);
  };
  const subtitleNow = () => otherLanguage() ? '' : cue?.text ?? '';

  /** Folga do recorte: a legenda costuma entrar com a fala e sair um pouco antes do fim. */
  const BEFORE_MS = 250;
  const AFTER_MS = 400;
  const cutAudio = async from => {
    await from.ended;
    await new Promise(resolve => { setTimeout(resolve, AFTER_MS + 300); });
    const { dataUrl, error } = await chrome.runtime.sendMessage({
      target: 'gravador', type: 'cut', start: from.start - BEFORE_MS, end: from.end + AFTER_MS
    }) ?? {};
    if (error) console.warn('Memorize: áudio não recortado.', error);
    return dataUrl;
  };
  const attachAudio = async (id, from) => {
    const shown = notice;
    const dataUrl = await cutAudio(from);
    if (undone.has(id)) return;
    if (!dataUrl) return say(`Não deu para gravar o áudio de “${from.text}”. A frase ficou só com o texto.`, notice === shown ? shown?.undo : undefined);
    await chrome.storage.local.set({ [`audio:${id}`]: { id, dataUrl } });
  };
  const hasAudio = from => audio.on && !!from && from.start - BEFORE_MS > audio.since;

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
    const same = !!from && sameSpeech(text, from);
    const withAudio = same && hasAudio(from);
    if (same) from.saved = id;
    const repeated = planNow()?.phraseKeys.includes(phraseKey(text)) || values('phrase:').some(p => phraseKey(p.text) === phraseKey(text));
    await put({ [`phrase:${id}`]: {
      id, text, media, at: Date.now(),
      scene: { url: `https://www.netflix.com/watch/${session.videoId}`, positionMs: Math.round(session.positionMs) }
    } });
    const hint = !audio.on && audioHint ? ' Para levar a voz do personagem, clique no ícone do Memorize na barra do navegador.' : '';
    if (hint) audioHint = false;
    say(repeated ? `Você já tinha guardado “${text}”. Entra neste episódio, mas não conta de novo.` : `Frase guardada ${withAudio ? 'com' : 'sem'} o áudio: “${text}”${hint}`, async () => {
      undone.add(id);
      delete store[`phrase:${id}`];
      await chrome.storage.local.remove([`phrase:${id}`, `audio:${id}`]);
    });
    if (withAudio) attachAudio(id, from).catch(err => console.warn('Memorize: frase sem áudio.', err));
  };

  // ---- Frases separadas ----
  // Cada vídeo tem uma lista em `pool:<id>`, e os áudios dela em `clip:<id da frase>`. Nada disso vai para
  // o app: só o que for escolhido vira frase, como se tivesse sido guardado na hora.
  const autoMode = () => store.auto ?? 'off';
  /** Separar frases não depende de ter um desafio; com ele pausado, nada acontece. */
  const separating = () => !planNow() || counting();
  const pools = () => values('pool:').filter(p => p.items.length > 0);
  const readyPool = () => pools().filter(p => p.done).sort((a, b) => b.at - a.at)[0];
  const ending = () => player.session?.durationMs > 0 && player.session.durationMs - player.session.positionMs < ENDING_MS;
  const clipKeys = items => items.map(i => `clip:${i.id}`);
  const remove = keys => { for (const key of keys) delete store[key]; return chrome.storage.local.remove(keys); };
  const missingPhrases = () => {
    const plan = planNow();
    return plan ? Math.max(0, plan.phrasesPerDay - phrasesToday(plan, values('phrase:'), Date.now())) : 0;
  };

  let known;
  let knownFrom;
  const knownNow = () => {
    if (!known || knownFrom !== store.known) { knownFrom = store.known; known = prepareKnown(store.known); }
    return known;
  };

  let partial; // fala que continua na legenda seguinte
  const consider = closed => {
    const { session } = player;
    const before = partial;
    partial = undefined;
    if (autoMode() === 'off' || !separating() || !media || !session || ending()) return;
    const joined = before && closed.start - before.end < 1500 && before.videoId === session.videoId
      ? { ...closed, text: `${before.text} ${closed.text}`, start: before.start } : closed;
    const rating = rate(joined.text, knownNow());
    if (!rating) {
      if (!before && !/[.!?]["”'’]?$/.test(closed.text)) partial = { ...closed, videoId: session.videoId };
      return;
    }
    const key = phraseKey(joined.text);
    if (planNow()?.phraseKeys.includes(key) || values('phrase:').some(p => phraseKey(p.text) === key)) return;

    const pool = store[`pool:${session.videoId}`] ?? { videoId: session.videoId, items: [] };
    const item = {
      id: crypto.randomUUID(), text: joined.text, ...rating,
      url: `https://www.netflix.com/watch/${session.videoId}`, positionMs: Math.max(0, Math.round(session.positionMs - (joined.end - joined.start)))
    };
    const items = addCandidate(pool.items, item);
    if (!items) return;
    void put({ [`pool:${session.videoId}`]: { ...pool, media, items, at: Date.now(), done: false } });
    void remove(clipKeys(pool.items.filter(i => !items.includes(i))));
    if (!hasAudio(joined)) return;
    cutAudio(joined).then(dataUrl => {
      // Enquanto o áudio era recortado, a frase pode ter sido escolhida ou perdido o lugar
      if (dataUrl && values('pool:').some(p => p.items.some(i => i.id === item.id))) return chrome.storage.local.set({ [`clip:${item.id}`]: dataUrl });
    }).catch(err => console.warn('Memorize: frase separada sem áudio.', err));
  };

  /** Transforma as escolhidas em frases guardadas e descarta o resto. */
  const choose = async (pool, ids) => {
    const chosen = pool.items.filter(i => ids.includes(i.id));
    const clips = await chrome.storage.local.get(clipKeys(pool.items));
    const now = Date.now();
    const saved = {};
    const audios = {};
    [...chosen].sort((a, b) => a.positionMs - b.positionMs).forEach(({ id, text, url, positionMs }, i) => {
      undone.delete(id);
      saved[`phrase:${id}`] = { id, text, media: pool.media, at: now + i, scene: { url, positionMs } };
      if (clips[`clip:${id}`]) audios[`audio:${id}`] = { id, dataUrl: clips[`clip:${id}`] };
    });
    await chrome.storage.local.set(audios);
    await put(saved);
    await remove([`pool:${pool.videoId}`, ...clipKeys(pool.items)]);
    choosing = undefined;
    if (chosen.length === 0) return render();
    say(`${count(chosen.length, 'frase guardada', 'frases guardadas')}`, async () => {
      for (const { id } of chosen) undone.add(id);
      await remove([...Object.keys(saved), ...Object.keys(audios)]);
      await chrome.storage.local.set(clips);
      await put({ [`pool:${pool.videoId}`]: { ...pool, done: true } });
    });
  };

  /** O vídeo terminou, ou o usuário passou para outro: é hora de perguntar ou de guardar. */
  const finish = async pool => {
    pool.done = true;
    await put({ [`pool:${pool.videoId}`]: pool });
    if (autoMode() === 'self' && planNow()?.phrasesPerDay > 0) {
      return choose(pool, pool.items.slice(0, missingPhrases()).map(i => i.id));
    }
    const n = Math.min(pool.items.length, SHOWN);
    notice = { text: `Separei ${count(n, 'frase', 'frases')} de ${mediaText(pool.media)}`, until: Date.now() + OFFER_MS, offer: pool.videoId };
  };
  const finishPools = () => {
    const pool = separating() && pools().find(p => !p.done && (p.videoId !== player.session?.videoId || ending()));
    if (pool) void finish(pool);
  };

  /** Apaga o que passou do prazo e os áudios que ficaram sem frase. */
  const cleanPools = async saved => {
    const old = values('pool:').filter(p => Date.now() - p.at > KEEP_POOL_MS);
    const alive = new Set(values('pool:').filter(p => !old.includes(p)).flatMap(p => clipKeys(p.items)));
    const keys = [...old.map(p => `pool:${p.videoId}`), ...Object.keys(saved).filter(key => key.startsWith('clip:') && !alive.has(key))];
    if (keys.length > 0) await remove(keys);
  };

  let choosing;             // { videoId, on: Set } enquanto a lista está aberta
  let playing;              // frase tocando na lista: { id, stop }
  const stopClip = () => { playing?.stop(); playing = undefined; };
  const playClip = async id => {
    stopClip();
    const { [`clip:${id}`]: dataUrl } = await chrome.storage.local.get(`clip:${id}`);
    if (!dataUrl) return;
    // Pelo AudioContext, porque a página da Netflix pode recusar um áudio que não é dela
    const context = new AudioContext();
    const source = context.createBufferSource();
    source.buffer = await context.decodeAudioData(Uint8Array.from(atob(dataUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
    source.connect(context.destination);
    const current = { id, stop: () => void context.close() };
    source.onended = () => { if (playing === current) { stopClip(); render(); } };
    source.start();
    playing = current;
    render();
  };

  const openChoice = async videoId => {
    const pool = store[`pool:${videoId}`];
    if (!pool) return;
    const items = pool.items.slice(0, SHOWN);
    const clips = await chrome.storage.local.get(clipKeys(items));
    choosing = { videoId, on: new Set(items.slice(0, missingPhrases()).map(i => i.id)) };
    notice = undefined;
    open = false;
    $('.choice ul').replaceChildren(...items.map(({ id, text: phrase, focus, why, positionMs }) => {
      const row = document.createElement('li');
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = choosing.on.has(id);
      box.onchange = () => { choosing.on[box.checked ? 'add' : 'delete'](id); render(); };
      const words = document.createElement('span');
      const mark = document.createElement('mark');
      mark.textContent = phrase.slice(...focus);
      const strong = document.createElement('strong');
      strong.append(phrase.slice(0, focus[0]), mark, phrase.slice(focus[1]));
      const reason = document.createElement('small');
      reason.textContent = `${why}, aos ${Math.floor(positionMs / 60_000)} min`;
      words.append(strong, reason);
      label.append(box, words);
      row.append(label);
      if (clips[`clip:${id}`]) {
        const play = document.createElement('button');
        play.type = 'button';
        play.dataset.id = id;
        play.setAttribute('aria-label', `Ouvir “${phrase}”`);
        play.innerHTML = icon('M8 5l11 7-11 7z', 18);
        play.onclick = () => void playClip(id);
        row.append(play);
      }
      return row;
    }));
    render();
  };

  // ---- Meta concluída ----
  const chime = all => {
    if (store.sound === false) return;
    if (audio.on) chrome.runtime.sendMessage({ target: 'gravador', type: 'chime', all }).catch(() => {});
    else globalThis.memorizeTocar(all).catch(err => console.warn('Memorize: toque não emitido.', err));
  };
  /** Verdadeiro uma vez por dia, quando a meta deixa de faltar. */
  const justReached = (goal, reached, today) => {
    if (!reached) { goal.missing = today; return false; }
    if (goal.missing !== today || goal.told === today) return false;
    goal.told = today;
    return true;
  };
  const celebrate = (plan, won, phrasesDone) => {
    const today = dayStart(Date.now());
    const reached = [
      justReached(goals.time, won, today) && `Meta de ${long(plan.minMinutes)} concluída. O dia de hoje já conta.`,
      justReached(goals.phrases, phrasesDone, today) && `Meta de ${count(plan.phrasesPerDay, 'frase', 'frases')} concluída.`
    ].filter(Boolean);
    if (reached.length === 0) return;
    chime(won && (phrasesDone || plan.phrasesPerDay === 0));
    // A frase que completou a meta ainda pode ser desfeita, então o aviso dela continua na tela
    const message = reached.join(' ');
    notice = notice && (notice.undo || notice.offer) ? { ...notice, text: `${notice.text}${/[.”]$/.test(notice.text) ? '' : '.'} ${message}` } : { text: message, until: Date.now() + UNDO_MS };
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
  .circles { display: flex; flex-direction: column; align-items: center; gap: 12px; transition: opacity .25s; }
  .circles.away { opacity: 0; } .circles.away button { pointer-events: none; }
  .item { position: relative; pointer-events: auto; }
  .circle, .tip, .notice { border: 1px solid #ffffff2e; background: #14181dc7; color: #fff; -webkit-backdrop-filter: blur(18px) saturate(1.5); backdrop-filter: blur(18px) saturate(1.5); box-shadow: 0 8px 24px #00000059; }
  .circle { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; width: 60px; height: 60px; padding: 0; border-radius: 50%; line-height: 1; transition: transform .18s cubic-bezier(.3, 1.4, .6, 1), background-color .18s, border-color .18s; }
  .circle:hover { transform: scale(1.07); border-color: #ffffff73; } .circle:active { transform: scale(.94); }
  .count:hover { background: #2a3038e0; }
  .quick { border-color: #ffffff4d; background: #0f72b0eb; } .quick:hover { background: #1786cc; } .quick.saved { background: #128a5b; animation: saved .35s; }
  .circle:disabled { opacity: 1; background: #14181dc7; } .circle:disabled svg { opacity: .55; } .circle:disabled:hover { transform: none; }
  @keyframes saved { 40% { transform: scale(1.14); } }
  @media (prefers-reduced-motion: reduce) { .circle, .circles, .ring * { transition: none !important; animation: none !important; } }
  .circle svg { display: block; } .circle > span { display: block; }
  .number { font-size: 21px; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; } .number.long { font-size: 17px; }
  .unit { font-size: 11px; font-weight: 600; color: #c9d1d9; } .circle > :empty { display: none; } .number:empty ~ .paused-icon { transform: scale(1.5); }
  .ring { position: absolute; inset: -1px; transform: rotate(-90deg); fill: none; stroke: #fff; } .count .ring { stroke: #62bdf0; } .count.paused .ring { stroke: #aab4bd; }
  .ring :first-child { stroke: #ffffff33; } .ring :last-child { stroke-linecap: round; transition: stroke-dashoffset .5s; }
  .circle > .badge { position: absolute; right: -4px; top: -4px; display: flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: #128a5b; box-shadow: 0 2px 6px #0008; }
  .quick > .badge { background: #14181d; }
  .tip { position: absolute; right: calc(100% + 12px); top: 50%; transform: translate(6px, -50%); padding: 8px 15px; border-radius: 22px; font-weight: 600; white-space: nowrap; pointer-events: none; opacity: 0; transition: opacity .15s, transform .15s; }
  .item:hover .tip, .circle:focus-visible + .tip { opacity: 1; transform: translate(0, -50%); } .quiet .tip, .away .tip { display: none; }
  .notice { display: flex; align-items: center; gap: 12px; max-width: 400px; min-height: 52px; padding: 4px 4px 4px 18px; border-radius: 27px; font-weight: 600; pointer-events: auto; flex-shrink: 0; }
  .circle > .number-badge { background: #fff; color: #14181d; font-size: 13px; font-weight: 700; } .number-badge:not([hidden]) + .badge { top: auto; bottom: -4px; }
  .notice button { border-color: transparent; background: #ffffff26; } .notice button:hover { background: #ffffff40; } .notice button[hidden] { display: none; } .notice:has(button[hidden]) { padding-right: 18px; }
  .panel[hidden] + .choice[hidden] + .notice { margin-top: 75px; } /* ao lado do círculo de guardar */
  .panel { width: 344px; min-height: 0; flex-shrink: 1; overflow: auto; padding: 24px; border-radius: 28px; background: #fff; box-shadow: 0 16px 40px #0006; display: flex; flex-direction: column; gap: 16px; pointer-events: auto; }
  .panel > * { flex-shrink: 0; }
  .choice { width: min(520px, calc(100vw - 140px)); } .choice ul { flex: 0 1 auto; min-height: 120px; overflow-y: auto; margin: 0; padding: 0; list-style: none; }
  .choice li { display: flex; align-items: center; gap: 12px; padding: 10px 2px; border-top: 1px solid #e5e5e5; }
  .choice label, .auto label { flex: 1; flex-direction: row; align-items: center; gap: 14px; min-height: 44px; min-width: 0; cursor: pointer; }
  .choice strong { display: block; font-size: 17px; line-height: 1.35; overflow-wrap: anywhere; } .choice small { display: block; margin-top: 2px; font-size: 14px; font-weight: 400; color: #525252; }
  mark { border-radius: 4px; background: #cfe9f8; color: inherit; }
  .choice li button { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; padding: 0; border-color: #b8cdd9; border-radius: 50%; } .choice li svg { stroke: #0a5c8f; } .choice li button.on { background: #cfe9f8; }
  .choice .row > * { flex: none; } .choice .row > .main { flex: 1; }
  input[type=checkbox], input[type=radio] { flex: none; width: 22px; height: 22px; min-height: 0; margin: 0; padding: 0; accent-color: #0a5c8f; }
  .auto { display: flex; flex-direction: column; } .auto label { justify-content: flex-start; font-size: 15px; } .auto fieldset { margin: 0; padding: 0 0 0 36px; border: 0; } .auto fieldset label { font-weight: 400; }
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
    <div class="auto">
      <label><input type="checkbox" name="auto">Separar frases para mim</label>
      <fieldset hidden aria-label="No fim do episódio">
        <label><input type="radio" name="mode" value="ask">Perguntar quais guardar</label>
        <label><input type="radio" name="mode" value="self">Guardar sozinho até a meta</label>
      </fieldset>
      <p class="small muted"></p>
      <button type="button" class="pending" style="margin-top:8px"></button>
    </div>
    <div class="auto sound"><label><input type="checkbox" name="sound">Tocar um som ao bater uma meta</label></div>
    <div class="audio"><h3 style="font-size:15px">Áudio original</h3><p class="small muted"></p><button type="button" style="margin-top:8px">Desligar áudio</button></div>
    <p class="waiting small muted" hidden></p>
    <button type="button" class="close">Fechar</button>
  </section>
  <section class="panel choice" aria-label="Frases separadas" hidden>
    <div><h2 style="font-size:22px"></h2><p class="small muted"></p></div>
    <ul></ul>
    <div class="row"><button type="button" class="main keep"></button><button type="button" class="later">Agora não</button><button type="button" class="drop">Descartar</button></div>
  </section>
  <div class="notice" role="status" hidden><span></span><button type="button">Desfazer</button></div>
  </div>
  <div class="circles">
    <div class="item"><button type="button" class="circle count">${ring(60, 3.5)}<span class="brand">${icon('M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4', 26, 1.9)}</span><span class="number"></span><span class="unit"></span><span class="paused-icon">${icon('M8 5v14M16 5v14', 16, 4)}</span><span class="badge">${icon(CHECK, 14)}</span></button><span class="tip"></span></div>
    <div class="item"><button type="button" class="circle quick">${ring(60, 3.5)}<span class="save-icon">${icon('M18 21l-6-4-6 4V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2zM12 7v6M9 10h6')}</span><span class="saved-icon">${icon(CHECK)}</span><span class="write-icon">${icon('M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4')}</span><span class="badge number-badge"></span><span class="badge">${icon('M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4', 14)}</span></button><span class="tip"></span></div>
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
    greenUntil = undo ? Date.now() + SAVED_MS : 0;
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
    // A ponta arredondada deixaria um pontinho mesmo com zero
    e.lastElementChild.style.opacity = part > 0 ? 1 : 0;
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
    if (!idle) celebrate(plan, won, goal > 0 && phrases >= goal);

    setBadge(idle ? '' : String(Math.floor(minutes)));
    const summary = idle ? idle[0] : [long(minutes), goal > 0 && `${phrases} de ${goal} frases`].filter(Boolean).join(' · ');
    $('.count').setAttribute('aria-expanded', String(open));
    $('.count').setAttribute('aria-label', `Memorize: ${summary}. ${open ? 'Fechar' : 'Abrir'} painel`);

    const total = Math.floor(minutes);
    const paused = idle ? !!plan?.paused : !session.playing;
    text('.number', !idle ? total < 60 ? String(total) : long(total) : '');
    $('.brand').hidden = !idle || paused;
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
      $('.notice button').hidden = !notice.undo && !notice.offer;
      text('.notice button', notice.offer ? 'Escolher' : 'Desfazer');
    }

    const subtitle = subtitleNow();
    const canSave = canSaveSubtitle();
    const saved = !!notice?.undo && now < greenUntil;
    const quickLabel = canSave || !plan ? 'Guardar frase' : 'Escrever frase';
    // Sem legenda para guardar, o círculo leva ao painel; sem desafio, o painel não tem onde escrever
    $('.quick').disabled = !canSave && !plan;
    $('.quick').setAttribute('aria-label', quickLabel);
    text('.quick + .tip', [quickLabel, goal > 0 && !idle && `${phrases} de ${goal}`].filter(Boolean).join(' · '));
    $('.quick').classList.toggle('saved', saved);
    $('.saved-icon').hidden = !saved;
    $('.save-icon').hidden = saved || quickLabel !== 'Guardar frase';
    $('.write-icon').hidden = saved || quickLabel === 'Guardar frase';
    $('.quick .badge:not(.number-badge)').hidden = !audio.on;
    const waitingPools = pools();
    const separated = waitingPools.reduce((sum, p) => sum + Math.min(SHOWN, p.items.length), 0);
    $('.number-badge').hidden = separated === 0;
    text('.number-badge', String(separated));
    setRing('.quick', idle || goal === 0 ? undefined : phrases / goal);

    // Somem junto com os controles da Netflix, para não ficar sobre a imagem
    $('.circles').classList.toggle('away', !open && !choosing && !notice && session.playing && now - lastMove > 3000 && !root.querySelector(':focus-visible'));
    $('.circles').classList.toggle('quiet', open || !!choosing || !!notice);

    const chosenPool = choosing && store[`pool:${choosing.videoId}`];
    if (!chosenPool) choosing = undefined;
    $('.choice').hidden = !choosing;
    if (choosing) {
      const n = choosing.on.size;
      const missing = missingPhrases();
      text('.choice h2', `Frases de ${mediaText(chosenPool.media)}`);
      text('.choice p', goal === 0 ? 'Marque as que você quer estudar.'
        : missing === 0 ? `Você já guardou ${phrases} de ${goal} hoje. Marque se quiser mais.`
        : `Você guardou ${phrases} de ${goal} hoje. ${n < missing ? `Com as marcadas, chega a ${phrases + n}.` : n === missing ? 'Com as marcadas, completa a meta.' : `Com as marcadas, passa da meta em ${n - missing}.`}`);
      text('.keep', n === 0 ? 'Marque uma frase' : `Guardar ${count(n, 'frase', 'frases')}`);
      $('.keep').disabled = n === 0;
      for (const button of root.querySelectorAll('.choice li button')) button.classList.toggle('on', button.dataset.id === playing?.id);
    }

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

    const mode = autoMode();
    $('.auto [name=auto]').checked = mode !== 'off';
    $('.auto fieldset').hidden = mode === 'off';
    for (const radio of root.querySelectorAll('[name=mode]')) radio.checked = radio.value === (goal > 0 ? mode : 'ask');
    $('.auto [value=self]').disabled = goal === 0;
    text('.auto p', mode === 'off' ? 'Você guarda cada frase com o clique.'
      : mode === 'self' && goal > 0 ? 'As melhores vão para a Leitura e o baralho no fim do episódio. O clique continua valendo.'
      : `No fim do episódio você escolhe. O clique continua valendo.${goal === 0 ? ' Para guardar sozinho, é preciso um desafio com meta de frases.' : ''}`);
    const ready = readyPool();
    $('.pending').hidden = !ready;
    if (ready) text('.pending', `Escolher de ${mediaText(ready.media)}`);

    $('.sound').hidden = !plan;
    $('[name=sound]').checked = store.sound !== false;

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
  const toggle = () => { open = !open; typing = false; choosing = undefined; stopClip(); render(); };
  const setAuto = value => { void put({ auto: value }); render(); };
  $('.auto [name=auto]').onchange = ({ target }) => setAuto(target.checked ? 'ask' : 'off');
  for (const radio of root.querySelectorAll('[name=mode]')) radio.onchange = () => setAuto(radio.value);
  // Ao ligar, toca uma vez para o usuário saber como é
  $('[name=sound]').onchange = ({ target }) => { void put({ sound: target.checked }); chime(false); };
  const closeChoice = act => () => {
    const pool = store[`pool:${choosing.videoId}`];
    const ids = [...choosing.on];
    stopClip();
    choosing = undefined;
    act(pool, ids);
  };
  $('.keep').onclick = closeChoice((pool, ids) => void choose(pool, ids));
  $('.drop').onclick = closeChoice(pool => void choose(pool, []));
  $('.later').onclick = closeChoice(() => say('Ficam esperando no painel por 7 dias'));
  $('.pending').onclick = () => void openChoice(readyPool().videoId);
  $('.count').onclick = toggle;
  $('.close').onclick = toggle;
  $('.quick').onclick = () => {
    if (canSaveSubtitle()) {
      if (cue.saved && !undone.has(cue.saved)) return say('Esta fala já está guardada');
      return void savePhrase(subtitleNow(), cue);
    }
    if (!open) toggle();
    textarea.focus();
  };
  $('.audio button').onclick = () => { audioHint = false; void askAudio('stop'); };
  $('.notice button').onclick = () => {
    const { undo, offer } = notice;
    if (offer) return void openChoice(offer);
    notice = undefined;
    void undo().then(render);
  };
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

  // Com o foco no botão clicado, a barra de espaço guardaria outra frase em vez de pausar o vídeo.
  // Quem usa o teclado chega com `detail` zero e continua com o foco
  root.addEventListener('click', e => { if (e.detail > 0) e.target.closest('button')?.blur(); }, true);

  // A Netflix usa letras e cliques como atalhos. Este script carrega antes dela e segura os que são do painel
  for (const type of ['keydown', 'keyup', 'keypress']) {
    window.addEventListener(type, e => { if (e.composedPath().includes(host)) e.stopImmediatePropagation(); }, true);
  }
  for (const type of ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel']) {
    host.addEventListener(type, e => e.stopPropagation());
  }
  window.addEventListener('mousemove', () => { lastMove = Date.now(); }, { passive: true, capture: true });
  // Com o som da aba captado, o Chrome prende a tela cheia dentro da janela. A janela acompanha o vídeo
  let windowBefore; // pedido em andamento ou concluído: como a janela estava
  const followFullscreen = () => {
    if (document.fullscreenElement && audio.on) {
      windowBefore ??= chrome.runtime.sendMessage({ type: 'window', state: 'fullscreen' }).catch(() => undefined);
    } else if (!document.fullscreenElement) restoreWindow();
  };
  const restoreWindow = () => {
    const before = windowBefore;
    windowBefore = undefined;
    void before?.then(state => { if (state && state !== 'fullscreen') return chrome.runtime.sendMessage({ type: 'window', state }); }).catch(() => {});
  };
  window.addEventListener('pagehide', () => { saveSession(); restoreWindow(); });
  document.addEventListener('fullscreenchange', () => { followFullscreen(); render(); });

  chrome.storage.onChanged.addListener(changes => {
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (/^(audio|clip):/.test(key)) continue;
      if (newValue === undefined) delete store[key];
      else store[key] = newValue;
    }
  });
  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message.type === 'clicked') {
      const wantsAudio = !!player.session && !audio.on;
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
    store = Object.fromEntries(Object.entries(saved).filter(([key]) => !/^(audio|clip):/.test(key)));
    void cleanPools(saved);
    window.addEventListener('message', ({ source, origin, data }) => {
      if (source !== window || origin !== location.origin || data?.from !== 'memorize-page') return;
      // Extensão atualizada com a página aberta: este script ficou órfão
      if (!chrome.runtime?.id) return host.remove();
      if (data.session?.videoId !== player.session?.videoId) { closeCue(); cue = undefined; partial = undefined; typing = false; }
      player = data;
      resolveMedia();
      track(Date.now());
      finishPools();
      render();
    });
  });
})();
