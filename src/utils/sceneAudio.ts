import { db, deletionKey, miningDb } from '../db/db';
import { decryptBlob, encryptBlob } from './crypto';
import type { TextLine } from '../types';
import type { MediaStore, MediaSyncOptions } from './mediaSync';

/**
 * Áudio original das frases guardadas pela extensão.
 *
 * Fica em uma tabela própria, e não em `note.audio`, por dois motivos: baralhos exportados não podem
 * levar esse som, e o backup principal carregaria todos os áudios a cada sincronização.
 */

const NOTE_PREFIX = 'mined-';
const MAX_DATA_URL = 1_000_000;

export interface ExtensionAudio { id: string; dataUrl: string }

function toBlob(dataUrl: unknown): Blob | undefined {
  if (typeof dataUrl !== 'string' || dataUrl.length > MAX_DATA_URL) return undefined;
  const [, type, content] = dataUrl.match(/^data:(audio\/(?:mp4|webm));base64,([A-Za-z0-9+/]+=*)$/) ?? [];
  if (!content) return undefined;
  return new Blob([Uint8Array.from(atob(content), char => char.charCodeAt(0))], { type });
}

/** A frase ainda existe na fila, na Leitura ou em um cartão. */
async function phraseExists(id: string): Promise<boolean> {
  return !!(await db.minedSentences.get(id) || await db.notes.get(NOTE_PREFIX + id) || await miningDb.miningItems.get(id));
}

async function dropOrphans() {
  for (const id of await db.sceneAudios.toCollection().primaryKeys() as string[]) {
    if (!(await phraseExists(id))) await db.sceneAudios.delete(id);
  }
}

export async function saveSceneAudios(audios: ExtensionAudio[]) {
  for (const { id, dataUrl } of audios) {
    const audio = toBlob(dataUrl);
    if (typeof id === 'string' && audio && await phraseExists(id)) await db.sceneAudios.put({ id, audio });
  }
  await dropOrphans();
}

/** Áudio original do cartão, se a frase veio com ele. */
export async function getSceneAudio(noteId: string | undefined): Promise<Blob | undefined> {
  if (!noteId?.startsWith(NOTE_PREFIX)) return undefined;
  return (await db.sceneAudios.get(noteId.slice(NOTE_PREFIX.length)))?.audio;
}

/** Áudios originais das frases de um texto da Leitura, pelo texto da frase. A linha tem o mesmo id da frase guardada. */
export async function getLineAudios(lines: TextLine[]): Promise<Map<string, Blob>> {
  const saved = lines.filter(l => l.id);
  const audios = await db.sceneAudios.bulkGet(saved.map(l => l.id!));
  return new Map(saved.flatMap((line, i) => audios[i] ? [[line.original, audios[i].audio] as const] : []));
}

const FILE_PREFIX = 'memorize_scene_';
const PARALLEL = 4;

const fileName = (id: string, type: string) => `${FILE_PREFIX}${id}.${type === 'audio/webm' ? 'webm' : 'mp4'}.enc`;

/** Envia e baixa os áudios das frases, um arquivo cifrado por áudio. Devolve quantos falharam. */
export async function syncSceneAudios(
  store: MediaStore, password: string, { onProgress = () => {}, replaceExisting = false }: MediaSyncOptions = {}
): Promise<{ failed: number }> {
  await db.flushDeletionLogs();
  await dropOrphans();
  const remote = await store.list(FILE_PREFIX);
  const local = new Set(await db.sceneAudios.toCollection().primaryKeys() as string[]);
  const tasks: (() => Promise<void>)[] = [];

  for (const id of local) {
    tasks.push(async () => {
      const audio = (await db.sceneAudios.get(id))?.audio;
      if (!audio) return;
      const name = fileName(id, audio.type);
      const oldId = remote.get(name);
      if (oldId && !replaceExisting) return;
      const encrypted = await encryptBlob(audio, password);
      if (oldId) await store.remove(oldId);
      await store.upload(name, encrypted);
    });
  }

  for (const [name, remoteId] of remote) {
    const [, id, format] = name.match(new RegExp(`^${FILE_PREFIX}(.+)\\.(mp4|webm)\\.enc$`)) ?? [];
    if (!id || local.has(id)) continue;
    tasks.push(async () => {
      if (await phraseExists(id)) {
        await db.sceneAudios.put({ id, audio: await decryptBlob(await store.download(remoteId), password, `audio/${format}`) });
      } else if (await db.deletions.get(deletionKey('minedSentences', id)) || await db.deletions.get(deletionKey('notes', NOTE_PREFIX + id))) {
        // Sem registro de exclusão, a frase pode só não ter chegado a este aparelho
        await store.remove(remoteId);
      }
    });
  }

  // Um áudio que falha não impede os demais: o que faltar é tentado na próxima vez
  let failed = 0;
  let done = 0;
  const work = async () => {
    for (let task = tasks.shift(); task; task = tasks.shift()) {
      try {
        await task();
      } catch (err) {
        console.error('Falha na sincronização do áudio de uma frase:', err);
        failed++;
      }
      if (++done % 10 === 0) onProgress(`Áudios das frases: ${done} conferidos, faltam ${tasks.length}`);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  return { failed };
}
