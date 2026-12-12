const LAST_REQUEST_KEY = 'memorize_persist_requested_at';
const RETRY_AFTER = 7 * 24 * 60 * 60 * 1000;

/** true = protegido; false = o navegador pode apagar; null = navegador sem suporte. */
export async function isStoragePersisted(): Promise<boolean | null> {
  if (!navigator.storage?.persisted) return null;
  return navigator.storage.persisted();
}

/** Pede ao navegador para não apagar o banco local quando faltar espaço em disco. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  localStorage.setItem(LAST_REQUEST_KEY, Date.now().toString());
  return (await navigator.storage.persisted()) || navigator.storage.persist();
}

/**
 * Versão para a abertura do app. Espera uma semana entre pedidos: o Chrome decide sozinho e
 * pode aceitar mais tarde, mas o Firefox mostra uma pergunta que não deve se repetir sempre.
 */
export async function ensurePersistentStorage(): Promise<void> {
  const lastRequest = Number(localStorage.getItem(LAST_REQUEST_KEY)) || 0;
  if (Date.now() - lastRequest < RETRY_AFTER) return;
  await requestPersistentStorage();
}
