import { expect, test } from '@playwright/test';
import { goTo, makePdf, mockGemini, openApp, openReading, readTable } from './helpers';

test('importa um PDF, pausa quando a cota acaba e continua sem repetir frases', async ({ page }) => {
  let calls = 0;
  await mockGemini(page, prompt => {
    if (!prompt.includes('TEXTO DO BLOCO')) return {};
    if (++calls === 2) return null;
    const lines = prompt.split('PROCESSADO:')[1].trim().split('\n');
    return { title: 'T', lines: lines.map(original => ({ original, translated: 'tradução', highlights: [] })) };
  });
  await openApp(page);
  await openReading(page);

  const sentences = Array.from({ length: 70 }, (_, i) => `Sentence number ${i}.`);
  await page.getByRole('button', { name: 'Importar do PDF' }).first().click();
  await page.locator('#append-pdf-file-input').setInputFiles({
    name: 'livro.pdf', mimeType: 'application/pdf', buffer: makePdf(sentences)
  });
  await page.getByRole('button', { name: 'Manter Atual' }).click();
  await page.getByRole('button', { name: 'Processar e Anexar' }).click();
  await goTo(page, 'Dashboard');

  const status = page.getByRole('status').filter({ hasText: 'Livro de Teste' });
  await expect(status).toContainText('1 de 3 blocos prontos, 30 frases salvas');
  await expect(status).toContainText('Importação pausada');

  await page.reload();
  await status.getByRole('button', { name: 'Continuar' }).click();
  await expect(status).toBeHidden();
  const text = (await readTable(page, 'texts')).find(t => t.id === 't');
  expect(text.lines.map((l: any) => l.original)).toEqual(sentences);
});
