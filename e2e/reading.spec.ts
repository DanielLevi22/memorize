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

test('PDF bilíngue: usa a tradução do material, sem repetir frases nem misturar idiomas', async ({ page }) => {
  await mockGemini(page, prompt => prompt.includes('TEXTO DO BLOCO')
    // A IA erra de propósito, juntando tudo numa frase só
    ? { title: 'T', lines: [{ original: 'She is not at home. Ela saiu de casa.', translated: '', highlights: ['home'] }] }
    : {});
  await openApp(page);
  await openReading(page);
  await page.getByRole('button', { name: 'Importar do PDF' }).first().click();
  await page.locator('#append-pdf-file-input').setInputFiles({
    name: 'aula.pdf', mimeType: 'application/pdf', buffer: makePdf([
      'Curso | Aula\n1\nShe is not at home because she went to the market with\nher mother. They want to buy some fresh apples and then\nthey will come back to make a very good pie for us.',
      'Curso | Aula\n2\nShe is not at home because she went to the market with\nher mother.\nEla saiu de casa porque foi ao mercado com\na sua querida tia.\nThey want to buy some fresh apples\nElas querem comprar umas belas frutas\nand then they will come back to make a very good pie for us.\ne depois elas voltam para fazer uma torta muito boa para todos.'
    ])
  });
  await page.getByRole('button', { name: 'Manter Atual' }).click();
  await page.getByRole('button', { name: 'Processar e Anexar' }).click();

  const saved = async () => (await readTable(page, 'texts')).find(t => t.id === 't')!.lines
    .map((l: { original: string; translated: string }) => [l.original, l.translated]);
  await expect.poll(saved).toEqual([
    ['She is not at home because she went to the market with her mother.', 'Ela saiu de casa porque foi ao mercado com a sua querida tia.'],
    ['They want to buy some fresh apples', 'Elas querem comprar umas belas frutas'],
    ['and then they will come back to make a very good pie for us.', 'e depois elas voltam para fazer uma torta muito boa para todos.']
  ]);
});
