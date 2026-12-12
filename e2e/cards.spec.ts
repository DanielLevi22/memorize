import { expect, test } from '@playwright/test';
import { mockGemini, openApp, openDeckMenu, readTable } from './helpers';

test('cria cartões em sequência e não perde o texto de uma frase repetida', async ({ page }) => {
  await openApp(page);
  await openDeckMenu(page, 'Adicionar Cartão');
  const front = page.locator('#card-front');
  const back = page.locator('#card-back');

  for (const phrase of ['look forward to', 'run out of']) {
    await front.fill(phrase);
    await back.fill('tradução');
    await back.press('Enter');
    await expect(front).toHaveValue('');
    await expect(front).toBeFocused();
  }

  await front.fill('run out of');
  await back.fill('repetida');
  await back.press('Enter');
  await expect(page.getByText('já existe neste baralho')).toBeVisible();
  await expect(front).toHaveValue('run out of');

  const fronts = (await readTable(page, 'cards')).map(c => c.front);
  expect(fronts.filter(f => f === 'run out of')).toHaveLength(1);
  expect(fronts).toContain('look forward to');
});

test('preenche com IA só os campos vazios', async ({ page }) => {
  await mockGemini(page, () => ({ translation: 'superar', example: 'She got over it.', explanation: 'da IA' }));
  await openApp(page);
  await openDeckMenu(page, 'Adicionar Cartão');
  await page.locator('#card-front').fill('get over');
  await page.locator('#card-explanation').fill('minha dica');
  await page.getByRole('button', { name: 'Preencher com IA' }).click();
  await expect(page.locator('#card-back')).toHaveValue('superar');
  await expect(page.locator('#card-context')).toHaveValue('She got over it.');
  await expect(page.locator('#card-explanation')).toHaveValue('minha dica');
});

test('o modal de nota cabe na tela mesmo com frases enormes', async ({ page }) => {
  await openApp(page);
  await openDeckMenu(page, 'Adicionar Cartão');
  await page.setViewportSize({ width: 390, height: 740 });
  const long = 'A very long sentence that keeps going. '.repeat(30) + 'x'.repeat(200);
  await page.locator('#card-front').fill(long);
  await page.locator('#card-context').fill(long);
  await expect(page.getByRole('button', { name: 'Criar Cartão' })).toBeInViewport({ ratio: 1 });
  const box = (await page.getByRole('dialog').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(740);
});
