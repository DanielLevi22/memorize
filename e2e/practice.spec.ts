import { expect, test, type Page } from '@playwright/test';
import { emptyReading, goTo, mockGemini, openApp, openDeckMenu, openReading, readTable, writeRow } from './helpers';

/** Troca microfone e voz do sistema por versões simuladas. `answers` são as falas, em ordem. */
async function fakeSpeech(page: Page, answers: string[]) {
  await page.addInitScript(queue => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    class FakeRecognition {
      onresult?: (e: unknown) => void;
      onend?: () => void;
      start() {
        setTimeout(() => {
          const transcript = queue.shift();
          if (transcript) this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal: true })] });
          this.onend?.();
        }, 100);
      }
      stop() {}
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition });
    window.speechSynthesis.speak = utterance => {
      spoken.push(utterance.text);
      setTimeout(() => utterance.dispatchEvent(new Event('end')), 50);
    };
  }, [...answers]);
}

const lines = [
  { id: 'l1', original: 'She climbed the mountain.', translated: 'Ela escalou a montanha.', highlights: [], mastered: false },
  { id: 'l2', original: 'It was cold outside.', translated: 'Estava frio lá fora.', highlights: [], mastered: false }
];

test('shadowing na leitura: repete a frase errada, avança sozinho e conclui', async ({ page }) => {
  await fakeSpeech(page, ['she the mountain', 'she climbed the mountain', 'it was cold outside']);
  await openApp(page);
  await openReading(page, { ...emptyReading, lines });
  await page.getByRole('button', { name: 'Texto + Áudio' }).click();
  await page.getByRole('button', { name: 'Shadowing' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Começar' }).click();
  await expect(dialog).toContainText('Sublinhado: o que faltou.');
  await expect(dialog).toContainText('Frase 2 de 2', { timeout: 10_000 });
  await expect(dialog).toContainText('Treino concluído!');
  await expect(dialog).toContainText('2 frase(s) praticada(s), precisão média de 100%');
  expect(await page.evaluate(() => (window as any).spoken)).toEqual([lines[0].original, lines[0].original, lines[1].original]);
});

test('shadowing pausa quando ninguém fala', async ({ page }) => {
  await fakeSpeech(page, []);
  await openApp(page);
  await openReading(page, { ...emptyReading, lines });
  await page.getByRole('button', { name: 'Texto + Áudio' }).click();
  await page.getByRole('button', { name: 'Shadowing' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByRole('dialog')).toContainText('Não ouvi nada');
});

test('karaokê: abre a faixa, mostra a letra e treina com shadowing', async ({ page }) => {
  await fakeSpeech(page, ['she climbed the mountain', 'it was cold outside']);
  await openApp(page);
  await writeRow(page, 'playlists', { id: 'p', name: 'Minha Playlist', createdAt: 1, updatedAt: 1 });
  await page.evaluate(() => new Promise<void>(resolve => {
    // WAV mudo de 2 segundos
    const rate = 8000;
    const samples = rate * 2;
    const view = new DataView(new ArrayBuffer(44 + samples));
    const ascii = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    ascii(0, 'RIFF'); view.setUint32(4, 36 + samples, true); ascii(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
    ascii(36, 'data'); view.setUint32(40, samples, true);
    for (let i = 0; i < samples; i++) view.setUint8(44 + i, 128);
    const open = indexedDB.open('MemorizeDatabase');
    open.onsuccess = () => {
      const tx = open.result.transaction('audioTracks', 'readwrite');
      tx.objectStore('audioTracks').put({
        id: 'a', playlistId: 'p', title: 'Faixa de Teste', audioFile: new Blob([view], { type: 'audio/wav' }), createdAt: 1, updatedAt: 1,
        transcriptionLines: [
          { id: '1', text: 'She climbed the mountain.', translation: 'Ela escalou a montanha.', startTime: 0, endTime: 0.6 },
          { id: '2', text: 'It was cold outside.', translation: 'Estava frio lá fora.', startTime: 1, endTime: 1.6 }
        ]
      });
      tx.oncomplete = () => { open.result.close(); resolve(); };
    };
  }));
  await page.reload();
  await goTo(page, 'Karaokê');
  await page.getByText('Faixa de Teste').first().click();
  await expect(page.getByText('It was cold outside.').first()).toBeVisible();
  await page.getByRole('button', { name: 'Shadowing' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByRole('dialog')).toContainText('Treino concluído!', { timeout: 15_000 });
});

test('cartões em lote: completa o que falta depois de uma falha e salva', async ({ page }) => {
  let calls = 0;
  await mockGemini(page, prompt => {
    if (!prompt.includes('lista numerada')) return {};
    if (++calls === 2) return null;
    const fronts = [...prompt.matchAll(/^(\d+)\. "(.+)"$/gm)];
    return { cards: fronts.map(([, number, front]) => ({ number: +number, translation: `pt ${front}`, example: '', explanation: 'Dica.' })) };
  });
  await openApp(page);
  await openDeckMenu(page, 'Adicionar Vários');
  const phrases = Array.from({ length: 20 }, (_, i) => `phrase ${i}`);
  await page.getByLabel('Lista de frases').fill([...phrases, 'ready made = pronta'].join('\n'));
  await page.getByRole('button', { name: 'Preencher com IA (21)' }).click();
  await page.getByRole('button', { name: 'Completar 5 restante(s)' }).click();
  await page.getByLabel('Incluir cartão 1', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Salvar 20 cartão(ões)' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  const cards = await readTable(page, 'cards');
  expect(cards.find(c => c.front === 'phrase 19')).toMatchObject({ back: 'pt phrase 19', explanation: 'Dica.' });
  expect(cards.find(c => c.front === 'ready made')).toMatchObject({ back: 'pronta' });
  expect(cards.some(c => c.front === 'phrase 0')).toBe(false);
});

test('texto compartilhado por outro app entra uma vez na fila de mineração', async ({ page }) => {
  await page.goto(`/?share_text=${encodeURIComponent('"I ran out of time."\n https://site.com/a')}`);
  await expect(page.getByText('Texto compartilhado salvo')).toBeVisible();
  await expect(page.getByText('I ran out of time.').first()).toBeVisible();
  await page.reload();
  await page.waitForTimeout(500);
  expect(new URL(page.url()).search).toBe('');
});
