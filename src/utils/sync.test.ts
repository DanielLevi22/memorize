import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db, deletionKey, SYNCED_TABLES, seedInitialData } from '../db/db';
import { exportDatabase, performMergeSync, replaceDatabase, restoreBackup, type ExportPayload } from './sync';

const payload = (parts: Partial<ExportPayload> = {}): ExportPayload => ({
  version: '1.2',
  exportType: 'full-sync',
  exportedAt: Date.now(),
  ...parts
});

const deck = (over = {}) => ({ id: 'd1', name: 'Deck', description: '', createdAt: 100, updatedAt: 100, ...over });
const card = (over = {}) => ({
  id: 'c1', deckId: 'd1', front: 'Hi', back: 'Oi', context: '', interval: 0, ease: 2.5, repetitions: 0,
  lapses: 0, dueDate: '2026-01-01', createdAt: 100, updatedAt: 100, ...over
});
const revision = (id: string, timestamp: number) => ({ id, cardId: 'c1', timestamp, rating: 3, ease: 2.5, interval: 4 });
const track = (over = {}) => ({
  id: 't1', playlistId: 'p1', title: 'Song', createdAt: 100, updatedAt: 100,
  audioFile: new Blob(['audio-bytes'], { type: 'audio/mpeg' }), ...over
});

/** Simula o backup passando pela nuvem: só sobrevive o que é serializável em JSON. */
const viaCloud = async (): Promise<ExportPayload> => JSON.parse(JSON.stringify(await exportDatabase()));

const resetDevice = async () => {
  await db.flushDeletionLogs();
  for (const name of SYNCED_TABLES) await db.table(name).clear();
  await db.flushDeletionLogs();
  await db.deletions.clear();
};

beforeEach(resetDevice);

describe('mesclagem', () => {
  it('adiciona um registro remoto que não existe localmente', async () => {
    await performMergeSync(payload({ decks: [deck({ name: 'Remoto' })] }));
    expect((await db.decks.get('d1'))?.name).toBe('Remoto');
  });

  it('usa a versão remota quando é mais recente', async () => {
    await db.decks.add(deck({ name: 'Local' }));
    await performMergeSync(payload({ decks: [deck({ name: 'Remoto', updatedAt: 200 })] }));
    expect((await db.decks.get('d1'))?.name).toBe('Remoto');
  });

  it('mantém a versão local quando é mais recente', async () => {
    await db.decks.add(deck({ name: 'Local', updatedAt: 300 }));
    await performMergeSync(payload({ decks: [deck({ name: 'Remoto', updatedAt: 200 })] }));
    expect((await db.decks.get('d1'))?.name).toBe('Local');
  });

  it('une históricos sem duplicar', async () => {
    await db.revisions.bulkAdd([revision('r1', 1000), revision('r2', 1100)]);
    await performMergeSync(payload({ revisions: [revision('r2', 1100), revision('r3', 1200)] }));
    expect((await db.revisions.toArray()).map(r => r.id).sort()).toEqual(['r1', 'r2', 'r3']);
  });

  it('aceita backups antigos, que chamavam os textos de `readings`', async () => {
    await performMergeSync(payload({ readings: [{ id: 'x', title: 'T', lines: [], createdAt: 1, updatedAt: 1 }] }));
    expect(await db.texts.get('x')).toMatchObject({ type: 'reading', showInReadings: true });
  });

  it('não deixa os cards iniciais de um aparelho novo apagarem o progresso da nuvem', async () => {
    await seedInitialData();
    await performMergeSync(payload({
      cards: [card({ id: 'card-1', deckId: 'essential-phrasal-verbs', interval: 30, updatedAt: 500 })]
    }));
    expect((await db.cards.get('card-1'))?.interval).toBe(30);
  });
});

describe('exclusões', () => {
  it('um item apagado não volta da nuvem', async () => {
    await db.decks.add(deck());
    await db.cards.bulkAdd([card(), card({ id: 'c2' })]);
    const cloud = await viaCloud();

    await db.decks.delete('d1');
    await db.cards.where('deckId').equals('d1').delete();
    await performMergeSync(cloud);

    expect(await db.decks.count()).toBe(0);
    expect(await db.cards.count()).toBe(0);
  });

  it('a exclusão chega ao outro aparelho', async () => {
    await db.decks.add(deck());
    await db.decks.delete('d1');
    const cloud = await viaCloud();

    await resetDevice();
    await db.decks.add(deck()); // O outro aparelho ainda tem o deck
    await performMergeSync(cloud);

    expect(await db.decks.count()).toBe(0);
    expect(await db.deletions.get(deletionKey('decks', 'd1'))).toBeDefined(); // E repassa adiante
  });

  it('vale também para históricos apagados, como conversas', async () => {
    await db.chatMessages.add({ id: 'm1', partnerId: 'alice', sender: 'user', text: 'Hi', timestamp: 100 });
    const cloud = await viaCloud();
    await db.chatMessages.where('partnerId').equals('alice').delete();
    await performMergeSync(cloud);
    expect(await db.chatMessages.count()).toBe(0);
  });

  it('um item editado depois da exclusão prevalece', async () => {
    await db.decks.add(deck());
    await db.decks.delete('d1');
    await db.flushDeletionLogs();
    await performMergeSync(payload({ decks: [deck({ name: 'Editado', updatedAt: Date.now() + 1000 })] }));
    expect((await db.decks.get('d1'))?.name).toBe('Editado');
  });

  it('registra também o clear() de uma tabela', async () => {
    await db.decks.add(deck());
    await db.decks.clear();
    await db.flushDeletionLogs();
    expect(await db.deletions.get(deletionKey('decks', 'd1'))).toBeDefined();
  });

  it('não registra nada quando a transação falha', async () => {
    await db.decks.add(deck());
    await db.transaction('rw', db.decks, async () => {
      await db.decks.delete('d1');
      throw new Error('falha');
    }).catch(() => {});
    await db.flushDeletionLogs();
    expect(await db.decks.count()).toBe(1);
    expect(await db.deletions.count()).toBe(0);
  });
});

describe('backup completo', () => {
  it('preserva playlists, tentativas de exame, notas e áudio dos cards', async () => {
    await db.playlists.add({ id: 'p1', name: 'P', createdAt: 1, updatedAt: 1, coverImage: new Blob(['img'], { type: 'image/png' }) });
    await db.cefrExamAttempts.add({
      id: 'a1', examId: 'e', level: 'A1', timestamp: 5, readingScore: 1, listeningScore: 1, writingScore: 1, overallScore: 1, passed: true
    });
    await db.cards.add(card({ noteId: 'n1', tags: ['verbo'], cardType: 'reversed', audio: new Blob(['som'], { type: 'audio/ogg' }) }));
    const cloud = await viaCloud();

    await resetDevice();
    await performMergeSync(cloud);

    expect(await (await db.playlists.get('p1'))!.coverImage!.text()).toBe('img');
    expect(await db.cefrExamAttempts.count()).toBe(1);
    const restored = (await db.cards.get('c1'))!;
    expect(restored).toMatchObject({ noteId: 'n1', tags: ['verbo'], cardType: 'reversed' });
    expect(await restored.audio!.text()).toBe('som');
    expect(restored.audio!.type).toBe('audio/ogg');
  });

  it('sincroniza a faixa sem o áudio e a marca como pendente de download', async () => {
    await db.audioTracks.add(track());
    const cloud = await viaCloud();
    expect(JSON.stringify(cloud)).not.toContain('Base64');

    await resetDevice();
    await performMergeSync(cloud);

    const restored = (await db.audioTracks.get('t1'))!;
    expect(restored.audioFile.size).toBe(0);
    expect(restored.pendingMedia).toEqual({ audioFile: { size: 11, type: 'audio/mpeg' } });
    // Reexportar daqui não pode fazer os outros aparelhos esquecerem que o áudio existe
    expect((await viaCloud()).audioTracks![0].media.audioFile.size).toBe(11);
  });

  it('mantém o áudio local quando só os dados da faixa mudaram', async () => {
    await db.audioTracks.add(track());
    const cloud = await viaCloud();
    cloud.audioTracks![0].title = 'Novo título';
    cloud.audioTracks![0].updatedAt = 900;
    await performMergeSync(cloud);

    const merged = (await db.audioTracks.get('t1'))!;
    expect(merged.title).toBe('Novo título');
    expect(await merged.audioFile.text()).toBe('audio-bytes');
    expect(merged.pendingMedia).toBeUndefined();
  });

  it('o arquivo de backup pode levar o áudio embutido', async () => {
    await db.audioTracks.add(track());
    const file = JSON.parse(JSON.stringify(await exportDatabase({ includeTrackAudio: true })));
    await resetDevice();
    await restoreBackup(file);
    expect(await (await db.audioTracks.get('t1'))!.audioFile.text()).toBe('audio-bytes');
  });
});

describe('substituir e restaurar', () => {
  it('o download substitui de verdade os dados locais', async () => {
    await db.decks.add(deck({ id: 'so-local' }));
    await replaceDatabase(payload({ decks: [deck()], cards: [] }));
    expect((await db.decks.toArray()).map(d => d.id)).toEqual(['d1']);
    await db.flushDeletionLogs();
    expect(await db.deletions.count()).toBe(0);
  });

  it('preserva tabelas que o backup antigo não tinha', async () => {
    await db.playlists.add({ id: 'p1', name: 'P', createdAt: 1, updatedAt: 1 });
    await replaceDatabase(payload({ decks: [], cards: [] }));
    expect(await db.playlists.count()).toBe(1);
  });

  it('recusa substituir a base por um backup sem decks e cards', async () => {
    await db.decks.add(deck());
    await expect(replaceDatabase(payload())).rejects.toThrow();
    expect(await db.decks.count()).toBe(1);
  });

  it('um item restaurado de arquivo sobrevive à próxima sincronização', async () => {
    await db.decks.add(deck());
    const file = await viaCloud();
    await db.decks.delete('d1');
    const cloudWithDeletion = await viaCloud();
    await new Promise(resolve => setTimeout(resolve, 2));

    await restoreBackup(file);
    await performMergeSync(cloudWithDeletion);
    expect(await db.decks.count()).toBe(1);
  });
});
