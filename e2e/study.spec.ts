import { expect, test, type Page } from '@playwright/test';
import { openApp, openDeckMenu, readTable } from './helpers';

const scheduling = async (page: Page) =>
  (await readTable(page, 'cards')).map(({ updatedAt: _updatedAt, ...card }) => card);

async function answerEasy(page: Page) {
  await page.keyboard.press('Space');
  await expect(page.locator('.flashcard-3d.flipped')).toBeVisible();
  // A nota pelo teclado exige dois toques
  await page.keyboard.press('4');
  await page.keyboard.press('4');
}

test('estuda o baralho e desfaz respostas no meio e no fim da sessão', async ({ page }) => {
  // Sem leitura automática, para não depender das vozes do sistema
  await page.addInitScript(() => localStorage.setItem('memorize_auto_play_audio', 'false'));
  await openApp(page);
  await openDeckMenu(page, 'Estudar');
  await page.getByRole('dialog').getByRole('button', { name: /Iniciar|Começar|Estudar/ }).last().click();

  const counter = page.getByText(/^\d+ \/ \d+ cartões$/);
  await expect(counter).toHaveText(/^0 \//);
  const total = Number((await counter.innerText()).match(/\/ (\d+)/)![1]);
  const before = await scheduling(page);

  const listening = page.getByText('Ouça a pronúncia');
  expect(await listening.count()).toBe(0);

  await answerEasy(page);
  await expect(counter).toHaveText(/^1 \//);
  await expect.poll(() => readTable(page, 'revisions').then(r => r.length)).toBe(1);

  await page.keyboard.press('z');
  await expect(counter).toHaveText(/^0 \//);
  expect(await readTable(page, 'revisions')).toHaveLength(0);
  expect(await scheduling(page)).toEqual(before);

  for (let i = 1; i <= total; i++) {
    await answerEasy(page);
    if (i < total) await expect(counter).toHaveText(new RegExp(`^${i} /`));
  }
  await expect(page.getByText('Sessão Concluída!')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer última resposta' }).click();
  await expect(counter).toHaveText('0 / 1 cartões');
  expect(await readTable(page, 'revisions')).toHaveLength(total - 1);
});
