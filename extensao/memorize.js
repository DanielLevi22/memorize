// Roda na página do Memorize e leva dados nos dois sentidos, sem servidor:
// tempo e frases vão da extensão para o app, e as metas voltam. Tudo fica no navegador do usuário.
(() => {
  /** Tempo para desfazer uma frase na Netflix antes de ela virar texto e cartão. */
  const UNDO_MS = 10_000;

  const post = message => window.postMessage({ from: 'memorize-extension', ...message }, location.origin);

  const sendInbox = async () => {
    const all = await chrome.storage.local.get(null);
    const items = prefix => Object.entries(all).filter(([key]) => key.startsWith(prefix)).map(([, value]) => value);
    const phrases = items('phrase:');
    const ready = phrases.filter(p => Date.now() - p.at >= UNDO_MS);
    // O áudio fica pronto depois da frase e só vai quando ela já foi ou está indo
    const held = new Set(phrases.filter(p => !ready.includes(p)).map(p => p.id));
    const audios = items('audio:').filter(a => !held.has(a.id));
    post({ type: 'inbox', sessions: items('session:'), phrases: ready, audios });
    if (ready.length < phrases.length) schedule(UNDO_MS);
  };

  let timer;
  const schedule = delay => {
    clearTimeout(timer);
    // Depois de atualizar a extensão, a página antiga perde o acesso a ela até ser recarregada
    timer = setTimeout(() => { if (chrome.runtime?.id) sendInbox().catch(() => {}); }, delay);
  };

  window.addEventListener('message', async ({ source, origin, data }) => {
    if (source !== window || origin !== location.origin || data?.from !== 'memorize-app' || !chrome.runtime?.id) return;
    if (data.type === 'hello') schedule(0);
    if (data.type === 'plan') await chrome.storage.local.set({ plan: data.plan, appUrl: location.origin });
    if (data.type === 'known') await chrome.storage.local.set({ known: data.phrases });
    if (data.type === 'ack') {
      const keys = [...data.sessions.map(s => `session:${s.id}`), ...data.phrases.map(id => `phrase:${id}`), ...(data.audios ?? []).map(id => `audio:${id}`)];
      const saved = await chrome.storage.local.get(keys);
      const version = Object.fromEntries(data.sessions.map(s => [`session:${s.id}`, s.updatedAt]));
      // A sessão pode ter crescido enquanto o app gravava; nesse caso ela fica para o próximo envio
      await chrome.storage.local.remove(keys.filter(key => !(key in version) || saved[key]?.updatedAt === version[key]));
    }
  });

  chrome.storage.onChanged.addListener(changes => {
    if (Object.entries(changes).some(([key, c]) => c.newValue && /^(session|phrase|audio):/.test(key))) schedule(300);
  });
  schedule(0);
})();
