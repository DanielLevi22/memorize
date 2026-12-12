import { expect, test } from '@playwright/test';
import { emptyReading, goTo, openApp, openKaraoke, openReading, readTable } from './helpers';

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
