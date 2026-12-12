import { db, deletionKey } from '../db/db';
import { decryptBlob, encryptBlob } from './crypto';
import { TRACK_MEDIA_FIELDS } from './sync';
import type { AudioTrack, TrackMediaField } from '../types';

/**
 * Sincronização dos áudios das faixas, um arquivo cifrado por áudio.
 *
 * Ficam fora do backup principal porque são grandes e quase nunca mudam: assim cada áudio sobe
 * e desce uma única vez, em vez de a biblioteca inteira trafegar a cada sincronização.
 */

/** Onde os arquivos ficam guardados. Abstraído para testar sem o Google Drive. */
export interface MediaStore {
  /** Nome -> id dos arquivos existentes que começam com o prefixo. */
  list(prefix: string): Promise<Map<string, string>>;
  upload(name: string, content: Blob): Promise<void>;
  download(id: string): Promise<Blob>;
  remove(id: string): Promise<void>;
}

export interface MediaSyncResult {
  uploaded: number;
  downloaded: number;
  failed: number;
  /** Áudios que nenhum aparelho enviou ainda. */
  missing: number;
}

export interface MediaSyncOptions {
  onProgress?: (message: string) => void;
  /** Reenvia os áudios que já estão na nuvem. Necessário quando a senha muda. */
  replaceExisting?: boolean;
}

export const MEDIA_PREFIX = 'memorize_media_';

// O tamanho faz parte do nome: se o instrumental for gerado de novo, vira outro arquivo
const mediaFileName = (trackId: string, field: TrackMediaField, size: number) =>
  `${MEDIA_PREFIX}${trackId}_${field}_${size}.enc`;

const trackIdFromFileName = (name: string): string | undefined =>
  name.match(new RegExp(`^${MEDIA_PREFIX}(.+)_(?:${TRACK_MEDIA_FIELDS.join('|')})_\\d+\\.enc$`))?.[1];

export async function syncTrackMedia(
  store: MediaStore,
  password: string,
  { onProgress = () => {}, replaceExisting = false }: MediaSyncOptions = {}
): Promise<MediaSyncResult> {
  const result: MediaSyncResult = { uploaded: 0, downloaded: 0, failed: 0, missing: 0 };
  await db.flushDeletionLogs();

  const trackIds = await db.audioTracks.toCollection().primaryKeys() as string[];
  const remote = await store.list(MEDIA_PREFIX);

  // Uma falha em um áudio não deve impedir os demais: o que faltar é tentado na próxima vez
  const attempt = async (label: string, action: () => Promise<void>) => {
    try {
      await action();
      return true;
    } catch (err) {
      console.error(`Falha na sincronização de áudio (${label}):`, err);
      result.failed++;
      return false;
    }
  };

  for (const [index, id] of trackIds.entries()) {
    const track = await db.audioTracks.get(id);
    if (!track) continue;

    for (const field of TRACK_MEDIA_FIELDS) {
      const blob = track[field];
      const wanted = track.pendingMedia?.[field];

      if (blob?.size) {
        const name = mediaFileName(id, field, blob.size);
        const oldId = remote.get(name);
        if (oldId && !replaceExisting) continue;
        onProgress(`Enviando áudio ${index + 1} de ${trackIds.length}: ${track.title}`);
        const ok = await attempt(name, async () => {
          const encrypted = await encryptBlob(blob, password);
          if (oldId) await store.remove(oldId);
          await store.upload(name, encrypted);
        });
        if (ok) result.uploaded++;
      } else if (wanted) {
        const name = mediaFileName(id, field, wanted.size);
        const remoteId = remote.get(name);
        if (!remoteId) {
          result.missing++;
          continue;
        }
        onProgress(`Baixando áudio ${index + 1} de ${trackIds.length}: ${track.title}`);
        const ok = await attempt(name, async () => {
          const content = await decryptBlob(await store.download(remoteId), password, wanted.type);
          await saveDownloadedMedia(id, field, content);
        });
        if (ok) result.downloaded++;
      }
    }
  }

  // Libera o espaço das faixas apagadas. Só remove com registro explícito de exclusão: uma faixa
  // que apenas não existe aqui pode ter acabado de ser enviada por outro aparelho.
  const existing = new Set(trackIds);
  for (const [name, remoteId] of remote) {
    const trackId = trackIdFromFileName(name);
    if (!trackId || existing.has(trackId)) continue;
    if (await db.deletions.get(deletionKey('audioTracks', trackId))) {
      await attempt(name, () => store.remove(remoteId));
    }
  }

  return result;
}

async function saveDownloadedMedia(id: string, field: TrackMediaField, content: Blob) {
  await db.transaction('rw', db.audioTracks, async () => {
    const track = await db.audioTracks.get(id);
    if (!track) return;
    const updated: AudioTrack = { ...track, [field]: content };
    const pending = { ...track.pendingMedia };
    delete pending[field];
    if (Object.keys(pending).length > 0) updated.pendingMedia = pending;
    else delete updated.pendingMedia;
    await db.audioTracks.put(updated); // Sem mexer em updatedAt: o conteúdo é o mesmo da nuvem
  });
}
