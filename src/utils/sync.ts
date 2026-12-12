import type { Table } from 'dexie';
import { db, miningDb, deletionKey, withoutDeletionLog, SYNCED_TABLES, type SyncedTable } from '../db/db';
import { getStreak, mergeStreaks, saveStreak } from './streak';
import type { AudioTrack, Deletion, MediaInfo, MiningItem, Streak, TrackMediaField } from '../types';

 

// --- BLOBS <-> BASE64 ---

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000; // Evita estourar o limite de argumentos do fromCharCode
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}

async function base64ToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}

/** Campos binários de cada tabela, gravados no JSON como `<campo>Base64`. */
const BLOB_FIELDS: Partial<Record<SyncedTable, string[]>> = {
  notes: ['audio'],
  cards: ['audio'],
  texts: ['pdfFile'],
  playlists: ['coverImage']
};

export const TRACK_MEDIA_FIELDS: TrackMediaField[] = ['audioFile', 'instrumentalFile', 'vocalFile'];

// --- FORMATO DO BACKUP ---

export type ExportPayload = {
  version: string;
  exportType: string;
  exportedAt: number;
  deletions?: Deletion[];
  streak?: Streak;
  cefrProgress?: Record<string, string>;
  readings?: any[]; // Nome antigo de `texts`
} & Partial<Record<SyncedTable, any[]>>;

const PROGRESS_KEYS = [
  'memorize_cefr_unlocked_level', 'memorize_cefr_start_level', 'memorize_cefr_target_level',
  'memorize_cefr_target_days', 'memorize_cefr_journey_start'
];

const hasLocalStorage = () => typeof localStorage !== 'undefined';

// --- EXPORTAÇÃO ---

async function serializeRow(table: SyncedTable, row: any, includeTrackAudio: boolean) {
  const out = { ...row };

  for (const field of BLOB_FIELDS[table] ?? []) {
    const blob = out[field] as Blob | undefined;
    delete out[field];
    if (blob) out[`${field}Base64`] = await blobToBase64(blob);
  }

  if (table === 'audioTracks') {
    // O áudio das faixas vai em arquivos separados (ver mediaSync.ts): embutido aqui, uma
    // biblioteca de músicas passaria do tamanho máximo de uma string no navegador.
    const media: Partial<Record<TrackMediaField, MediaInfo>> = { ...row.pendingMedia };
    delete out.pendingMedia;
    for (const field of TRACK_MEDIA_FIELDS) {
      const blob = out[field] as Blob | undefined;
      delete out[field];
      if (!blob?.size) continue;
      media[field] = { size: blob.size, type: blob.type };
      if (includeTrackAudio) out[`${field}Base64`] = await blobToBase64(blob);
    }
    out.media = media;
  }

  return out;
}

/** Tamanho total, em bytes, dos áudios das faixas guardadas neste aparelho. */
export async function getTrackAudioSize(): Promise<number> {
  let total = 0;
  await db.audioTracks.each(track => {
    for (const field of TRACK_MEDIA_FIELDS) total += track[field]?.size ?? 0;
  });
  return total;
}

/** Exporta toda a base de dados em um único objeto JSON serializável. */
export async function exportDatabase(
  { includeTrackAudio = false }: { includeTrackAudio?: boolean } = {}
): Promise<ExportPayload> {
  await db.flushDeletionLogs();

  const payload: ExportPayload = {
    version: '1.2',
    exportType: 'full-sync',
    exportedAt: Date.now(),
    deletions: await db.deletions.toArray()
  };

  for (const table of SYNCED_TABLES) {
    const rows = [];
    for (const row of await db.table(table).toArray()) {
      rows.push(await serializeRow(table, row, includeTrackAudio));
    }
    payload[table] = rows;
  }

  if (hasLocalStorage()) {
    payload.streak = getStreak();
    payload.cefrProgress = Object.fromEntries(
      PROGRESS_KEYS.flatMap(key => {
        const value = localStorage.getItem(key);
        return value === null ? [] : [[key, value]];
      })
    );
  }

  return payload;
}

// --- IMPORTAÇÃO ---

async function deserializeRow(table: SyncedTable, remote: any): Promise<any> {
  const row = { ...remote };

  for (const field of BLOB_FIELDS[table] ?? []) {
    const encoded = row[`${field}Base64`];
    delete row[`${field}Base64`];
    if (encoded) row[field] = await base64ToBlob(encoded);
  }

  if (table === 'texts') {
    // Campos ausentes em backups antigos
    row.type ||= 'reading';
    row.showInReadings ??= true;
  }

  if (table === 'audioTracks') {
    const media: NonNullable<AudioTrack['pendingMedia']> = row.media ?? {};
    delete row.media;
    const local = await db.audioTracks.get(row.id);
    const pending: NonNullable<AudioTrack['pendingMedia']> = {};

    for (const field of TRACK_MEDIA_FIELDS) {
      const encoded = row[`${field}Base64`];
      delete row[`${field}Base64`];
      const info = media[field];
      if (encoded) {
        row[field] = await base64ToBlob(encoded);
      } else if (info) {
        const localBlob = local?.[field];
        if (localBlob?.size === info.size) row[field] = localBlob;
        else pending[field] = info;
      }
    }

    row.audioFile ??= new Blob([], { type: pending.audioFile?.type });
    if (Object.keys(pending).length > 0) row.pendingMedia = pending;
  }

  return row;
}

/** Momento da última mudança do item. Registros de histórico só têm `timestamp`. */
const lastChange = (row: any): number => row.updatedAt ?? row.timestamp ?? 0;

const isDeleted = (deletion: Deletion | undefined, row: any): boolean =>
  !!deletion && deletion.deletedAt > Math.max(lastChange(row), deletion.revivedAt ?? 0);

function mergeDeletions(a: Deletion[], b: Deletion[]): Map<string, Deletion> {
  const merged = new Map<string, Deletion>();
  for (const item of [...a, ...b]) {
    const known = merged.get(item.key);
    const revivedAt = Math.max(known?.revivedAt ?? 0, item.revivedAt ?? 0);
    merged.set(item.key, {
      key: item.key,
      deletedAt: Math.max(known?.deletedAt ?? 0, item.deletedAt),
      ...(revivedAt ? { revivedAt } : {})
    });
  }
  return merged;
}

/** Converte as tabelas presentes no payload. Feito antes da transação, pois usa `fetch`. */
async function deserializeTables(payload: ExportPayload): Promise<Map<SyncedTable, any[]>> {
  const tables = new Map<SyncedTable, any[]>();
  for (const table of SYNCED_TABLES) {
    const remote = payload[table] ?? (table === 'texts' ? payload.readings : undefined);
    if (!Array.isArray(remote)) continue;
    const rows = [];
    for (const row of remote) rows.push(await deserializeRow(table, row));
    tables.set(table, rows);
  }
  return tables;
}

/** Grava tudo ou nada: uma falha no meio não deixa a base pela metade. */
function writeTransaction(fn: () => Promise<void>): Promise<void> {
  const tables: Table[] = [...SYNCED_TABLES.map(name => db.table(name)), db.deletions];
  return db.transaction('rw', tables, async tx => {
    withoutDeletionLog(tx);
    await fn();
  });
}

const CEFR_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function importProgress(payload: ExportPayload, overwrite: boolean) {
  if (!hasLocalStorage()) return;
  if (payload.streak) saveStreak(overwrite ? payload.streak : mergeStreaks(getStreak(), payload.streak));

  for (const [key, value] of Object.entries(payload.cefrProgress ?? {})) {
    if (!PROGRESS_KEYS.includes(key)) continue;
    const local = localStorage.getItem(key);
    const advancesLevel = key === 'memorize_cefr_unlocked_level' &&
      CEFR_ORDER.indexOf(value) > CEFR_ORDER.indexOf(local ?? '');
    if (overwrite || local === null || advancesLevel) localStorage.setItem(key, value);
  }
}

/**
 * Mescla os dados da nuvem com os locais, nos dois sentidos: vence a versão mais recente de
 * cada item, e o que foi apagado em um aparelho é apagado no outro.
 */
export async function performMergeSync(remotePayload: ExportPayload): Promise<void> {
  await db.flushDeletionLogs();
  const remoteTables = await deserializeTables(remotePayload);

  await writeTransaction(async () => {
    const deletions = mergeDeletions(await db.deletions.toArray(), remotePayload.deletions ?? []);

    for (const name of SYNCED_TABLES) {
      const table = db.table(name);
      const local = new Map<string, any>((await table.toArray()).map(row => [row.id, row]));
      const toDelete: string[] = [];
      const toWrite: any[] = [];

      for (const row of local.values()) {
        if (isDeleted(deletions.get(deletionKey(name, row.id)), row)) toDelete.push(row.id);
      }
      for (const row of remoteTables.get(name) ?? []) {
        if (isDeleted(deletions.get(deletionKey(name, row.id)), row)) continue;
        const current = local.get(row.id);
        if (!current || lastChange(row) > lastChange(current)) toWrite.push(row);
      }

      // Gravar por último: um item excluído localmente e editado depois no outro aparelho volta
      await table.bulkDelete(toDelete);
      await table.bulkPut(toWrite);
    }

    await db.deletions.bulkPut([...deletions.values()]);
  });

  importProgress(remotePayload, false);
}

/**
 * Substitui os dados locais pelos da nuvem. Tabelas que o backup não contém (versões antigas)
 * são preservadas, em vez de esvaziadas.
 */
export async function replaceDatabase(payload: ExportPayload): Promise<void> {
  await db.flushDeletionLogs();
  const tables = await deserializeTables(payload);
  if (!tables.has('decks') || !tables.has('cards')) {
    throw new Error('O backup está incompleto e não pode substituir os dados locais.');
  }

  await writeTransaction(async () => {
    for (const [name, rows] of tables) {
      await db.table(name).clear();
      await db.table(name).bulkPut(rows);
    }
    await db.deletions.clear();
    await db.deletions.bulkPut(payload.deletions ?? []);
  });

  importProgress(payload, true);
}

/**
 * Restaura um arquivo de backup: grava todos os itens dele e mantém o que só existe aqui.
 * Itens apagados depois do backup voltam, inclusive para os outros aparelhos.
 */
export async function restoreBackup(payload: ExportPayload): Promise<void> {
  await db.flushDeletionLogs();
  const tables = await deserializeTables(payload);
  const now = Date.now();

  await writeTransaction(async () => {
    for (const [name, rows] of tables) {
      await db.table(name).bulkPut(rows);
      const known = await db.deletions.bulkGet(rows.map(row => deletionKey(name, row.id)));
      await db.deletions.bulkPut(
        known.filter(item => item !== undefined).map(item => ({ ...item, revivedAt: now }))
      );
    }
  });

  importProgress(payload, false);
}

export interface MiningSyncPayload {
  version: string;
  exportType: 'mining-sync';
  miningItems: MiningItem[];
  miningDeletions: { id: string; deletedAt: number }[];
  exportedAt: number;
}

export async function exportMiningDatabase(): Promise<MiningSyncPayload> {
  const miningItems = await miningDb.miningItems.toArray();
  const miningDeletions = await miningDb.miningDeletions.toArray();
  return {
    version: '1.0',
    exportType: 'mining-sync',
    miningItems,
    miningDeletions,
    exportedAt: Date.now()
  };
}

export async function mergeMiningSync(remotePayload: MiningSyncPayload): Promise<void> {
  // 1. Process deletions
  const localDeletions = await miningDb.miningDeletions.toArray();
  const remoteDeletions = remotePayload.miningDeletions || [];

  // Merge deletions (keep union of deletions, filtered to last 14 days)
  const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const mergedDeletionsMap = new Map<string, number>();

  localDeletions.forEach(d => {
    if (d.deletedAt > fourteenDaysAgo) {
      mergedDeletionsMap.set(d.id, d.deletedAt);
    }
  });

  remoteDeletions.forEach(d => {
    if (d.deletedAt > fourteenDaysAgo) {
      const existing = mergedDeletionsMap.get(d.id) || 0;
      if (d.deletedAt > existing) {
        mergedDeletionsMap.set(d.id, d.deletedAt);
      }
    }
  });

  const allDeletionIds = new Set(mergedDeletionsMap.keys());

  // Filter remote items (exclude deleted ones)
  const filteredRemoteItems = (remotePayload.miningItems || []).filter(item => !allDeletionIds.has(item.id));

  // Delete matching items from local database
  const localItems = await miningDb.miningItems.toArray();
  for (const localItem of localItems) {
    if (allDeletionIds.has(localItem.id)) {
      await miningDb.miningItems.delete(localItem.id);
    }
  }

  // 2. Traditional two-way merge on remaining items
  const currentLocalItems = await miningDb.miningItems.toArray();
  const localMap = new Map<string, MiningItem>(currentLocalItems.map(item => [item.id, item]));

  for (const remoteItem of filteredRemoteItems) {
    const localItem = localMap.get(remoteItem.id);
    if (!localItem) {
      await miningDb.miningItems.add(remoteItem);
    } else {
      const remoteUpdate = remoteItem.updatedAt || 0;
      const localUpdate = localItem.updatedAt || 0;
      if (remoteUpdate > localUpdate) {
        await miningDb.miningItems.put(remoteItem);
      }
    }
  }

  // Save the merged deletions list
  await miningDb.miningDeletions.clear();
  const newDeletions = Array.from(mergedDeletionsMap.entries()).map(([id, deletedAt]) => ({ id, deletedAt }));
  await miningDb.miningDeletions.bulkPut(newDeletions);
}
