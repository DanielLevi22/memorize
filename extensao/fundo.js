// O botão da barra do navegador abre e fecha o painel, e mostra os minutos do dia.
chrome.action.onClicked.addListener(tab => {
  // Fora da Netflix não há painel para abrir
  chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});

chrome.runtime.onMessage.addListener(({ type, text }, { tab }) => {
  if (type !== 'badge' || !tab) return;
  void chrome.action.setBadgeBackgroundColor({ color: '#0a5c8f' });
  void chrome.action.setBadgeText({ tabId: tab.id, text });
});
