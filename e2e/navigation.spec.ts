import { expect, test } from '@playwright/test';
import { goTo, openApp } from './helpers';

const tabs = [
  'Plano de Hoje', 'Objetivos', 'Dashboard', 'Exames', 'Leitura', 'Trilha de Leitura', 'Conversação', 'Estatísticas',
  'Baralhos', 'Playlist', 'Karaokê', 'Banco de Cards', 'Mineração', 'Meu Perfil', 'Configurações', 'Histórico', 'Guia'
];

test('todas as abas abrem sem erros', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await openApp(page);
  for (const tab of tabs) {
    await goTo(page, tab);
    await expect(page.locator('main'), tab).not.toBeEmpty();
    await page.waitForTimeout(300);
    await expect(page.getByText('Algo deu errado'), tab).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
