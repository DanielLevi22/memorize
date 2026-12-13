// O botão da barra do navegador abre o painel e liga o áudio original: o Chrome só permite
// ouvir uma aba depois desse clique.
chrome.action.onClicked.addListener(async tab => {
  try {
    const { wantsAudio } = await chrome.tabs.sendMessage(tab.id, { type: 'clicked' });
    if (wantsAudio) await startAudio(tab.id);
  } catch {
    // Fora da Netflix não há painel para abrir
  }
});

async function startAudio(tabId) {
  let result;
  try {
    if (!(await chrome.offscreen.hasDocument())) {
      await chrome.offscreen.createDocument({
        url: 'gravador.html', reasons: ['USER_MEDIA'], justification: 'Recortar o áudio das frases que o usuário guarda.'
      });
    }
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    result = await chrome.runtime.sendMessage({ target: 'gravador', type: 'start', streamId, tabId });
  } catch (err) {
    result = { on: false, error: String(err) };
  }
  if (result.error) console.warn('Memorize: áudio não ligado.', result.error);
  await chrome.tabs.sendMessage(tabId, { type: 'audio', on: result.on, failed: !result.on });
}

/** Muda a janela e devolve como ela estava antes. */
async function setWindow(windowId, state) {
  const before = (await chrome.windows.get(windowId)).state;
  if (before !== state) await chrome.windows.update(windowId, { state });
  return before;
}

chrome.runtime.onMessage.addListener(({ type, text, tabId, state }, { tab }, respond) => {
  if (type === 'window' && tab) {
    setWindow(tab.windowId, state).then(respond, () => respond());
    return true;
  }
  if (type === 'audio-ended') chrome.tabs.sendMessage(tabId, { type: 'audio', on: false }).catch(() => {});
  if (type !== 'badge' || !tab) return;
  void chrome.action.setBadgeBackgroundColor({ color: '#0a5c8f' });
  void chrome.action.setBadgeText({ tabId: tab.id, text });
});
