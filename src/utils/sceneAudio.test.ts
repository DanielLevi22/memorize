import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, miningDb } from '../db/db';
import type { MediaStore } from './mediaSync';
import { getLineAudios, getSceneAudio, saveSceneAudios, syncSceneAudios } from './sceneAudio';
import { exportDatabase } from './sync';

class MemoryStore implements MediaStore {
  files = new Map<string, Blob>();
  failNext = false;
  async list(prefix: string) { return new Map([...this.files.keys()].filter(n => n.startsWith(prefix)).map(n => [n, n])); }
  async upload(name: string, content: Blob) {
    if (this.failNext) { this.failNext = false; throw new Error('rede'); }
    this.files.set(name, content);
  }
  async download(id: string) { return this.files.get(id)!; }
  async remove(id: string) { this.files.delete(id); }
}

const dataUrl = (text: string, type = 'audio/mp4') => `data:${type};base64,${btoa(text)}`;
const addPhrase = (id: string) => db.minedSentences.put({ id, originalText: id, translation: '', timestamp: 1 } as never);

beforeEach(async () => {
  await Promise.all([db.sceneAudios.clear(), db.minedSentences.clear(), db.notes.clear(), miningDb.miningItems.clear()]);
  await db.flushDeletionLogs();
  await db.deletions.clear();
});

describe('saveSceneAudios', () => {
  it('liga o áudio ao cartão da frase, e a nenhum outro', async () => {
    await addPhrase('a');
    await saveSceneAudios([{ id: 'a', dataUrl: dataUrl('voz') }]);
    const audio = (await getSceneAudio('mined-a'))!;
    expect(await audio.text()).toBe('voz');
    expect(audio.type).toBe('audio/mp4');
    expect(await getSceneAudio('a')).toBeUndefined();
    expect(await getSceneAudio(undefined)).toBeUndefined();
  });

  it('entrega à Leitura só as frases do texto que têm áudio', async () => {
    await addPhrase('a');
    await saveSceneAudios([{ id: 'a', dataUrl: dataUrl('voz') }]);
    const line = (id: string | undefined, original: string) => ({ id, original, translated: '', highlights: [], mastered: false });
    const audios = await getLineAudios([line('a', 'One.'), line('b', 'Two.'), line(undefined, 'Three.')]);
    expect([...audios.keys()]).toEqual(['One.']);
  });

  it('recusa o que não é áudio e frase que não existe', async () => {
    await addPhrase('a');
    await saveSceneAudios([
      { id: 'a', dataUrl: dataUrl('<script>', 'text/html') }, { id: 'a', dataUrl: 'https://exemplo.com/a.mp4' },
      { id: 'a', dataUrl: undefined as never }, { id: 'apagada', dataUrl: dataUrl('voz') }
    ]);
    expect(await db.sceneAudios.count()).toBe(0);
  });

  it('fica fora do backup e some junto com a frase', async () => {
    await addPhrase('a');
    await saveSceneAudios([{ id: 'a', dataUrl: dataUrl('voz') }]);
    expect(JSON.stringify(await exportDatabase())).not.toContain(btoa('voz'));
    await db.minedSentences.delete('a');
    await saveSceneAudios([]);
    expect(await db.sceneAudios.count()).toBe(0);
  });
});

describe('syncSceneAudios', () => {
  it('leva os áudios ao outro aparelho, cifrados e uma vez só', async () => {
    const store = new MemoryStore();
    await addPhrase('a');
    await addPhrase('b');
    await saveSceneAudios([{ id: 'a', dataUrl: dataUrl('voz a') }, { id: 'b', dataUrl: dataUrl('voz b', 'audio/webm') }]);
    store.failNext = true;
    expect(await syncSceneAudios(store, 'senha')).toEqual({ failed: 1 });
    expect(await syncSceneAudios(store, 'senha')).toEqual({ failed: 0 });
    expect(store.files.size).toBe(2);
    const before = [...store.files.values()];
    expect(await before[0].text()).not.toContain('voz');
    await syncSceneAudios(store, 'senha');
    expect([...store.files.values()]).toEqual(before);

    await db.sceneAudios.clear();
    await syncSceneAudios(store, 'senha');
    expect(await (await getSceneAudio('mined-a'))!.text()).toBe('voz a');
    expect((await getSceneAudio('mined-b'))!.type).toBe('audio/webm');
  });

  it('reenvia tudo quando a senha muda', async () => {
    const store = new MemoryStore();
    await addPhrase('a');
    await saveSceneAudios([{ id: 'a', dataUrl: dataUrl('voz') }]);
    await syncSceneAudios(store, 'antiga');
    await syncSceneAudios(store, 'nova', { replaceExisting: true });
    await db.sceneAudios.clear();
    expect(await syncSceneAudios(store, 'nova')).toEqual({ failed: 0 });
    expect(await db.sceneAudios.count()).toBe(1);
  });

  it('apaga da nuvem só com registro de exclusão', async () => {
    const store = new MemoryStore();
    await addPhrase('a');
    await saveSceneAudios([{ id: 'a', dataUrl: dataUrl('voz') }]);
    await syncSceneAudios(store, 'senha');
    await db.minedSentences.delete('a');
    await db.flushDeletionLogs();
    const [deletion] = await db.deletions.toArray();
    await db.deletions.clear();
    await syncSceneAudios(store, 'senha');
    expect(store.files.size).toBe(1);
    await db.deletions.put(deletion);
    await syncSceneAudios(store, 'senha');
    expect(store.files.size).toBe(0);
  });
});
