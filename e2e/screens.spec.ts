import { expect, test } from '@playwright/test';
import { emptyReading, goTo, openApp, openKaraoke, openReading, readTable, writeRow } from './helpers';

const lines = [
  { id: 'l1', original: 'She climbed the mountain.', translated: 'Ela escalou a montanha.', highlights: [], mastered: false },
  { id: 'l2', original: 'It was cold outside.', translated: 'Estava frio lá fora.', highlights: [], mastered: false }
];

test('leitura: edita, anexa e apaga frases', async ({ page }) => {
  await openApp(page);
  await openReading(page, { ...emptyReading, lines });
  const saved = async () => (await readTable(page, 'texts')).find(t => t.id === 't')!.lines.map((l: { original: string }) => l.original);

  await page.getByTitle('Editar frase').first().click();
  const original = page.locator('textarea').first();
  await original.fill('');
  // Tecla a tecla: o campo perderia o foco se o componente fosse recriado a cada letra
  await page.keyboard.type('She climbed the hill.');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect.poll(saved).toEqual(['She climbed the hill.', 'It was cold outside.']);

  await page.getByRole('button', { name: /(Adicionar|Anexar) Frase/ }).first().click();
  await page.getByPlaceholder('Frase original...').fill('We went home.');
  await page.getByPlaceholder('Tradução...').fill('Fomos para casa.');
  await page.keyboard.press('Enter');
  await expect.poll(saved).toHaveLength(3);

  await page.getByTitle('Deletar frase').nth(1).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect.poll(saved).toEqual(['She climbed the hill.', 'We went home.']);
});

test('leitura: cria cartões a partir das frases', async ({ page }) => {
  await openApp(page);
  await openReading(page, { ...emptyReading, lines });
  const before = (await readTable(page, 'cards')).length;
  await page.getByRole('button', { name: 'Adicionar ao Baralho' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('She climbed the mountain.');
  await dialog.locator('[data-slot="dialog-footer"]').getByRole('button').last().click();
  await expect.poll(async () => (await readTable(page, 'cards')).length).toBeGreaterThan(before);
});

test('leitura: modo escrita confere a frase digitada', async ({ page }) => {
  await openApp(page);
  await openReading(page, { ...emptyReading, lines });
  await page.getByRole('button', { name: 'Texto + Áudio' }).click();
  await page.getByRole('button', { name: 'Modo Escrita' }).click();
  const input = page.getByPlaceholder('Digite a frase em inglês...');
  await input.click();
  await page.keyboard.type('she climbed the mountain');
  await page.getByRole('button', { name: 'Verificar' }).click();
  await expect(page.getByText('Excelente Escrita!')).toBeVisible();
});

test('leitura: cria uma coleção', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Leitura');
  await page.getByRole('button', { name: /(Nova|Criar) Coleção/ }).first().click();
  await page.getByPlaceholder(/Livro Jack Hannaford/).click();
  await page.keyboard.type('Minha Coleção');
  await page.getByRole('dialog').getByRole('button', { name: 'Criar Coleção' }).click();
  await expect(page.getByText('Minha Coleção').first()).toBeVisible();
});

test('karaokê: ajusta, salva e apaga a letra', async ({ page }) => {
  await openApp(page);
  await openKaraoke(page);
  await page.getByTitle('Editar Letras').click();
  for (const tab of ['Transcrever', 'Manual & LRC', 'Buscar Letra']) {
    await page.getByRole('button', { name: tab, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Ajustar Frases (Tempos)' }).click();
  const isLine = () => [...document.querySelectorAll('input')].find(i => i.value === 'It was cold outside.');
  await page.waitForFunction(isLine);
  await page.evaluate(() => {
    const input = [...document.querySelectorAll('input')].find(i => i.value === 'It was cold outside.')!;
    input.focus();
    input.select();
  });
  await page.keyboard.type('It was hot outside.');
  await page.getByRole('button', { name: /Salvar/ }).last().click();
  await expect.poll(async () => JSON.stringify(await readTable(page, 'audioTracks')) + JSON.stringify(await readTable(page, 'texts')))
    .toContain('It was hot outside.');

  await page.getByTitle(/Excluir a transcrição/).click();
  await page.getByRole('button', { name: 'Confirmar e Excluir' }).click();
  await expect(page.getByText('It was hot outside.')).toHaveCount(0);
});

test('karaokê: importa a letra para uma pasta e traduz o que falta', async ({ page }) => {
  await page.route('https://api.mymemory.translated.net/**', route => route.fulfill({
    json: { responseStatus: 200, responseData: { translatedText: 'Tradução grátis' } }
  }));
  await openApp(page);
  await openKaraoke(page);
  await writeRow(page, 'texts', {
    ...emptyReading, id: 'letra', title: 'Faixa de Teste', type: 'transcription', showInReadings: false, collectionId: undefined,
    lines: [{ ...lines[0], startTime: 0 }, { ...lines[1], translated: '', startTime: 1 }]
  });
  const [track] = await readTable(page, 'audioTracks');
  await page.evaluate(id => new Promise<void>(resolve => {
    const open = indexedDB.open('MemorizeDatabase');
    open.onsuccess = () => {
      const store = open.result.transaction('audioTracks', 'readwrite').objectStore('audioTracks');
      const get = store.get(id);
      get.onsuccess = () => { store.put({ ...get.result, textId: 'letra' }).onsuccess = () => { open.result.close(); resolve(); }; };
    };
  }), track.id);
  await page.reload();
  await goTo(page, 'Karaokê');
  await page.getByText('Faixa de Teste').first().click();

  await page.getByTitle('Importar música para o menu de Leitura').click();
  const dialog = page.getByRole('dialog', { name: 'Exportar para Leitura' });
  await expect(dialog).toContainText('2 frase(s)');
  await expect(dialog.getByRole('button', { name: 'Confirmar e Enviar' })).toBeDisabled();
  await dialog.getByLabel('Pasta de Destino').selectOption('new_collection');
  await dialog.getByPlaceholder('Nome da Nova Pasta...').fill('Minhas Músicas');
  await dialog.getByRole('button', { name: 'Confirmar e Enviar' }).click();
  await expect(dialog).toHaveCount(0);

  const saved = async () => (await readTable(page, 'texts')).find(t => t.id === 'letra')!;
  await expect.poll(async () => (await saved()).lines.map((l: { translated: string }) => l.translated))
    .toEqual(['Ela escalou a montanha.', 'Tradução grátis']);
  const folder = (await readTable(page, 'readingCollections')).find(c => c.title === 'Minhas Músicas')!;
  expect(await saved()).toMatchObject({ showInReadings: true, collectionId: folder.id, category: 'music' });

  // Reabrir mostra a pasta atual e permite ocultar
  await page.getByTitle('Configurar Pasta de Importação').click();
  await expect(dialog.getByLabel('Pasta de Destino')).toHaveValue(folder.id);
  await dialog.getByRole('button', { name: 'Ocultar das Leituras' }).click();
  await expect.poll(async () => (await saved()).showInReadings).toBe(false);
});

test('mineração: exporta uma frase para uma pasta nova', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Mineração');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('MemorizeMiningDatabase');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('miningItems', 'readwrite');
      tx.objectStore('miningItems').put({
        id: 'm', type: 'text', originalText: 'Break a leg.', translation: 'Boa sorte.', status: 'pending', createdAt: 1, updatedAt: 1
      });
      tx.oncomplete = () => { open.result.close(); resolve(); };
    };
  }));
  await page.reload();
  await goTo(page, 'Mineração');
  await page.getByRole('button', { name: /Exportar/ }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Exportar para Leitura' });
  await dialog.getByLabel('Pasta de Destino').selectOption('new_collection');
  await dialog.getByPlaceholder('Nome da Nova Pasta...').fill('Séries');
  await dialog.getByRole('button', { name: 'Confirmar e Enviar' }).click();
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect.poll(async () => JSON.stringify(await readTable(page, 'texts'))).toContain('Break a leg.');
  expect((await readTable(page, 'readingCollections')).map(c => c.title)).toContain('Séries');
});

test('karaokê: modo leitura mostra a letra com tradução, traduz o que falta e toca da frase', async ({ page }) => {
  await page.route('https://api.mymemory.translated.net/**', route => route.fulfill({
    json: { responseStatus: 200, responseData: { translatedText: 'Tradução grátis' } }
  }));
  await openApp(page);
  await openKaraoke(page);
  const [track] = await readTable(page, 'audioTracks');
  // Letra antiga, guardada na própria faixa e sem uma das traduções
  await page.evaluate(id => new Promise<void>(resolve => {
    const open = indexedDB.open('MemorizeDatabase');
    open.onsuccess = () => {
      const store = open.result.transaction('audioTracks', 'readwrite').objectStore('audioTracks');
      const get = store.get(id);
      get.onsuccess = () => {
        delete get.result.transcriptionLines[1].translation;
        store.put(get.result).onsuccess = () => { open.result.close(); resolve(); };
      };
    };
  }), track.id);
  await page.reload();
  await goTo(page, 'Karaokê');
  await page.getByText('Faixa de Teste').first().click();

  await page.locator('main').getByRole('button', { name: 'Leitura', exact: true }).click();
  const rows = page.getByTitle('Tocar a partir desta frase');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Ela escalou a montanha.');
  await page.getByRole('button', { name: 'Traduzir grátis' }).click();
  await expect(rows.nth(1)).toContainText('Tradução grátis');
  await expect(page.getByRole('button', { name: 'Traduzir grátis' })).toHaveCount(0);
  expect((await readTable(page, 'texts')).find(t => t.title === 'Faixa de Teste')).toMatchObject({ showInReadings: false });

  // Os controles de voz continuam dentro da tela
  const voice = await page.getByRole('button', { name: 'Remover Voz' }).boundingBox();
  expect(voice!.x + voice!.width).toBeLessThan(1230);

  await rows.nth(1).click();
  await expect(rows.nth(1)).toHaveAttribute('aria-current', 'true');
  await page.getByTitle('Ocultar traduções').click();
  await expect(rows.first()).not.toContainText('Ela escalou a montanha.');
});
