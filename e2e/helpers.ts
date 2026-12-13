import { expect, type Page } from '@playwright/test';

/** Lê uma tabela inteira do banco local. */
export function readTable<T = any>(page: Page, table: string): Promise<T[]> {
  return page.evaluate(name => new Promise<any[]>((resolve, reject) => {
    const open = indexedDB.open('MemorizeDatabase');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const rows = open.result.transaction(name).objectStore(name).getAll();
      rows.onsuccess = () => { open.result.close(); resolve(rows.result); };
    };
  }), table);
}

export async function writeRow(page: Page, table: string, row: object) {
  await page.evaluate(({ name, value }) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('MemorizeDatabase');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(name, 'readwrite');
      tx.objectStore(name).put(value);
      tx.oncomplete = () => { open.result.close(); resolve(); };
    };
  }), { name: table, value: row });
}

/** Abre o app e espera o baralho de exemplo existir. */
export async function openApp(page: Page) {
  await page.goto('/');
  await expect.poll(() => readTable(page, 'cards').then(c => c.length).catch(() => 0)).toBeGreaterThan(0);
}

export const goTo = (page: Page, tab: string) =>
  page.locator('aside').getByRole('button', { name: tab }).first().click();

export async function openDeckMenu(page: Page, item: string) {
  await goTo(page, 'Baralhos');
  await page.locator('main').getByRole('button', { name: '⚙️' }).first().click();
  await page.getByRole('button', { name: item }).click();
}

/** Responde às chamadas do Gemini com o que `reply` devolver; `null` simula cota esgotada. */
export async function mockGemini(page: Page, reply: (prompt: string) => object | null) {
  await page.addInitScript(() => localStorage.setItem('memorize_gemini_api_key', 'chave-de-teste'));
  await page.route('https://generativelanguage.googleapis.com/**', async route => {
    if (!route.request().url().includes(':generateContent')) return route.fulfill({ json: { models: [] } });
    const body = reply(route.request().postDataJSON().contents[0].parts[0].text);
    if (!body) return route.fulfill({ status: 429, json: { error: { message: 'quota' } } });
    return route.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] } });
  });
}

/** PDF mínimo; `\n` dentro da página quebra a linha. */
export function makePdf(pages: string[]): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  pages.forEach((text, i) => {
    const stream = `BT /F1 12 Tf 40 700 Td ${text.split('\n').map(line => `(${line}) Tj`).join(' 0 -16 Td ')} ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
    );
  });
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

export const emptyReading = {
  id: 't', title: 'Livro de Teste', type: 'reading', showInReadings: true, collectionId: 'c',
  fullTextOriginal: '', fullTextTranslated: '', lines: [] as object[], createdAt: 1, updatedAt: 1
};

/** Cria um texto e o abre no leitor. */
export async function openReading(page: Page, reading: object = emptyReading) {
  await writeRow(page, 'readingCollections', { id: 'c', title: 'Pasta de Teste', createdAt: 1, updatedAt: 1 });
  await writeRow(page, 'texts', reading);
  await page.evaluate(() => localStorage.setItem('memorize_active_reading_id', 't'));
  await page.reload();
  await goTo(page, 'Leitura');
}

/** Cria uma playlist com uma faixa já com letra e abre o estúdio. */
export async function openKaraoke(page: Page) {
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
}
