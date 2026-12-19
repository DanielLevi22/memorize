// Utilitários de Criptografia usando Web Crypto API (Nativo do Navegador)

function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  // Em blocos: somar um caractere por vez cria um objeto por byte e estoura a memória da aba em
  // backups grandes. Múltiplo de 3, para só o último bloco ter preenchimento (`=`).
  const chunkSize = 0x6000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + chunkSize))));
  }
  return parts.join('');
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Deriva uma chave de criptografia AES de 256 bits a partir de uma senha e um sal (salt) usando PBKDF2.
 */
async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const passwordKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as any,
      iterations: 100000,
      hash: 'SHA-256',
    },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedEnvelope {
  salt: string;
  iv: string;
  ciphertext: string;
  version: string;
  updatedAt: number;
}

/**
 * Criptografa dados em texto puro com AES-GCM 256 a partir de uma senha.
 */
export async function encryptData(data: string, password: string): Promise<EncryptedEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  
  const encoder = new TextEncoder();
  const rawData = encoder.encode(data);

  const key = await deriveKey(password, salt);
  
  const ciphertextBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv,
    },
    key,
    rawData
  );

  return {
    salt: arrayBufferToBase64(salt),
    iv: arrayBufferToBase64(iv),
    ciphertext: arrayBufferToBase64(ciphertextBuffer),
    version: 'memorize-encrypted-v1',
    updatedAt: Date.now(),
  };
}

/**
 * Descriptografa dados criptografados contidos em um envelope JSON com uma senha.
 */
export async function decryptData(envelope: EncryptedEnvelope, password: string): Promise<string> {
  try {
    const salt = new Uint8Array(base64ToArrayBuffer(envelope.salt));
    const iv = new Uint8Array(base64ToArrayBuffer(envelope.iv));
    const ciphertext = base64ToArrayBuffer(envelope.ciphertext);

    const key = await deriveKey(password, salt);

    const decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      key,
      ciphertext
    );

    const decoder = new TextDecoder();
    return decoder.decode(decryptedBuffer);
  } catch (err: any) {
    console.error('Falha na decriptografia de dados:', err);
    throw new Error('Senha incorreta ou arquivo de sincronização corrompido.');
  }
}

const SALT_BYTES = 16;
const IV_BYTES = 12;

/** Cifra um arquivo. Formato binário: salt (16) + iv (12) + conteúdo, sem o custo do base64. */
export async function encryptBlob(blob: Blob, password: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await blob.arrayBuffer());
  return new Blob([salt, iv, ciphertext], { type: 'application/octet-stream' });
}

/** Inverso de `encryptBlob`. Lança erro se a senha estiver errada ou o arquivo corrompido. */
export async function decryptBlob(blob: Blob, password: string, type: string): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const salt = bytes.slice(0, SALT_BYTES);
  const iv = bytes.slice(SALT_BYTES, SALT_BYTES + IV_BYTES);
  const key = await deriveKey(password, salt);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, bytes.slice(SALT_BYTES + IV_BYTES));
  return new Blob([plain], { type });
}
