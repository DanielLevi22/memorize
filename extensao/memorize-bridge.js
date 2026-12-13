// Roda na página do Memorize e leva dados nos dois sentidos, sem servidor:
// app -> window.postMessage -> armazenamento da extensão -> Netflix, e de volta.
(() => {
  const send = value => value && window.postMessage({ memorize: 'watching', value }, location.origin);
  window.addEventListener('message', ({ source, data }) => {
    if (source !== window) return;
    if (data?.memorize === 'goals') void chrome.storage.local.set({ goals: String(data.value) });
    // O app pede quando termina de carregar; antes disso ninguém ouviria
    if (data?.memorize === 'hello') void chrome.storage.local.get('watching').then(saved => send(saved.watching));
  });
  chrome.storage.onChanged.addListener(changes => send(changes.watching?.newValue));
})();
