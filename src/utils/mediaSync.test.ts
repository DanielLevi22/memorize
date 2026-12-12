import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { syncTrackMedia, type MediaStore } from './mediaSync';
import { exportDatabase, performMergeSync } from './sync';

class MemoryStore implements MediaStore {
  files = new Map<string, Blob>();
  failNext = false;
  async list(prefix: string) {
    return new Map([...this.files.keys()].filter(n => n.startsWith(prefix)).map(n => [n, n]));
  }
  async upload(name: string, content: Blob) {
    if (this.failNext) { this.failNext = false; throw new Error('rede'); }
    this.files.set(name, content);
  }
  async download(id: string) { return this.files.get(id)!; }
  async remove(id: string) { this.files.delete(id); }
}

const resetDevice = async () => {
  await db.audioTracks.clear();
  await db.flushDeletionLogs();
  await db.deletions.clear();
};

const addTrack = (id = 't1', text = 'musica') => db.audioTracks.add({
  id, playlistId: 'p', title: id, createdAt: 1, updatedAt: 1, audioFile: new Blob([text], { type: 'audio/mpeg' })
});

beforeEach(resetDevice);

describe('syncTrackMedia', () => {
  it('leva o áudio de um aparelho ao outro, cifrado', async () => {
    const store = new MemoryStore();
    await addTrack();
    expect(await syncTrackMedia(store, 'senha')).toMatchObject({ uploaded: 1, failed: 0 });
    expect(await [...store.files.values()][0].text()).not.toContain('musica');

    const cloud = JSON.parse(JSON.stringify(await exportDatabase()));
    await resetDevice();
    await performMergeSync(cloud);
    expect(await syncTrackMedia(store, 'senha')).toMatchObject({ downloaded: 1, failed: 0 });

    const track = (await db.audioTracks.get('t1'))!;
    expect(await track.audioFile.text()).toBe('musica');
    expect(track.audioFile.type).toBe('audio/mpeg');
    expect(track.pendingMedia).toBeUndefined();
  });

  it('não reenvia o que já está na nuvem', async () => {
    const store = new MemoryStore();
    await addTrack();
    await syncTrackMedia(store, 'senha');
    expect(await syncTrackMedia(store, 'senha')).toMatchObject({ uploaded: 0, downloaded: 0 });
  });

  it('continua após uma falha e tenta de novo na próxima vez', async () => {
    const store = new MemoryStore();
    await addTrack('t1', 'um');
    await addTrack('t2', 'dois!');
    store.failNext = true;
    expect(await syncTrackMedia(store, 'senha')).toMatchObject({ uploaded: 1, failed: 1 });
    expect(await syncTrackMedia(store, 'senha')).toMatchObject({ uploaded: 1, failed: 0 });
  });

  it('apaga da nuvem só o áudio de faixas excluídas de propósito', async () => {
    const store = new MemoryStore();
    await addTrack('t1');
    await syncTrackMedia(store, 'senha');
    store.files.set('memorize_media_outro-aparelho_audioFile_5.enc', new Blob(['x']));

    await db.audioTracks.delete('t1');
    await syncTrackMedia(store, 'senha');
    expect([...store.files.keys()]).toEqual(['memorize_media_outro-aparelho_audioFile_5.enc']);
  });

  it('recifra os áudios quando a senha muda', async () => {
    const store = new MemoryStore();
    await addTrack();
    await syncTrackMedia(store, 'antiga');
    expect(await syncTrackMedia(store, 'nova', { replaceExisting: true })).toMatchObject({ uploaded: 1 });
    expect(store.files.size).toBe(1);

    const cloud = JSON.parse(JSON.stringify(await exportDatabase()));
    await resetDevice();
    await performMergeSync(cloud);
    expect(await syncTrackMedia(store, 'nova')).toMatchObject({ downloaded: 1, failed: 0 });
  });

  it('senha errada mantém o áudio pendente', async () => {
    const store = new MemoryStore();
    await addTrack();
    await syncTrackMedia(store, 'senha');
    const cloud = JSON.parse(JSON.stringify(await exportDatabase()));
    await resetDevice();
    await performMergeSync(cloud);
    expect(await syncTrackMedia(store, 'outra')).toMatchObject({ downloaded: 0, failed: 1 });
    expect((await db.audioTracks.get('t1'))!.pendingMedia).toBeDefined();
  });
});
