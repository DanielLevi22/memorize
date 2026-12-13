import { expect, test, type Page } from '@playwright/test';
import { goTo, openApp, readTable, writeRow } from './helpers';

const main = (page: Page) => page.locator('main');
const button = (page: Page, name: string | RegExp) => main(page).getByRole('button', { name });

async function mockTranslation(page: Page) {
  await page.route('https://api.mymemory.translated.net/**', route =>
    route.fulfill({ json: { responseStatus: 200, responseData: { translatedText: 'Essa foi por pouco.' } } }));
}

async function createChallenge(page: Page, model = 'Desafio dos 100 dias', adjust?: () => Promise<void>) {
  await goTo(page, 'Objetivos');
  await button(page, new RegExp(`: ${model}`)).click();
  await adjust?.();
  await button(page, 'Conferir desafio').click();
  await button(page, 'Começar desafio').click();
  await expect(page.getByRole('heading', { name: 'Hoje', exact: true })).toBeVisible();
}

test('objetivos: cria o desafio e registra tempo à mão', async ({ page }) => {
  await openApp(page);
  await createChallenge(page);
  await expect(main(page)).toContainText('Assistir mais 1h');
  expect((await readTable(page, 'decks')).map(d => d.name)).toContain('Desafio dos 100 dias');

  await button(page, 'Registrar tempo').click();
  await page.getByLabel('Filme ou série').fill('The Long Summer');
  await button(page, 'Filme').click();
  await page.getByLabel('Quanto tempo').fill('75');
  await button(page, 'Salvar').click();

  await expect(main(page)).toContainText('O dia já vale');
  await expect(main(page)).toContainText('1h15 de 100h assistidas');

  // Apagar um registro errado desfaz a conta
  await button(page, 'Apagar registro: The Long Summer').click();
  await button(page, 'Apagar').click();
  await expect(main(page)).toContainText('0 min de 100h assistidas');
});

test('objetivos: cronômetro continua com o app fechado e a frase vira texto e cartão', async ({ page }) => {
  await mockTranslation(page);
  await page.clock.install({ time: new Date('2026-12-13T15:00:00-03:00') });
  await openApp(page);
  await createChallenge(page);

  await button(page, 'Assistir na TV').click();
  await page.getByLabel('Filme ou série').fill('The Blacklist');
  await page.getByLabel('Episódio').fill('4');
  await button(page, 'Dei play, começar').click();
  await page.getByLabel('Ouviu uma frase boa?').fill('That was close.');
  await button(page, 'Anotar').click();
  await expect(main(page)).toContainText('1 anotada');

  await page.clock.setSystemTime(new Date('2026-12-13T16:02:00-03:00'));
  await page.reload();
  await goTo(page, 'Objetivos');
  await expect(page.getByRole('timer')).toContainText('1:02:');
  await button(page, 'Terminei').click();
  await expect(main(page)).toContainText('dia conquistado');
  await button(page, 'Salvar com 1 frase').click();

  await expect(main(page)).toContainText('The Blacklist, T1 E4');
  await expect(main(page)).toContainText('Minerar mais 9 frases');
  await expect.poll(async () => (await readTable(page, 'notes')).filter(n => n.fields[0] === 'That was close.').map(n => n.tags))
    .toEqual([['The Blacklist', 'T1 E4']]);
  const text = (await readTable(page, 'texts')).find(t => t.title === 'T1 E4');
  expect(text.lines[0].translated).toBe('Essa foi por pouco.');
  expect((await readTable(page, 'readingCollections')).map(c => c.title)).toContain('The Blacklist');
});

test('objetivos: pergunta pelo cronômetro esquecido e corrige o tempo', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-13T12:00:00-03:00') });
  await openApp(page);
  await createChallenge(page);
  await button(page, 'Assistir na TV').click();
  await page.getByLabel('Filme ou série').fill('Paper Planes');
  await button(page, 'Dei play, começar').click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-12-13T18:10:00-03:00'));
  await page.reload();
  await goTo(page, 'Objetivos');
  await button(page, 'Parei antes: corrigir o tempo').click();
  await page.getByLabel('Tempo assistido').fill('45');
  await button(page, 'Usar 45 min').click();
  await button(page, 'Salvar').click();
  await expect(main(page)).toContainText('45 de 60 min');
});

test('objetivos: edita, pausa, recomeça e encerra', async ({ page }) => {
  await openApp(page);
  await createChallenge(page, 'Um mês para começar');

  await button(page, 'Editar desafio').click();
  await page.getByLabel('Mínimo por dia').fill('20');
  await button(page, 'Salvar mudanças').click();
  await expect(page.getByRole('dialog')).toContainText('de 30 min para 20 min');
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(main(page)).toContainText('0 de 20 min');

  await button(page, 'Editar desafio').click();
  await button(page, 'Pausar desafio').click();
  await expect(main(page)).toContainText('Pausado desde');
  await button(page, 'Retomar desafio').click();
  await expect(main(page)).toContainText('Assistir mais 20 min');

  await button(page, 'Editar desafio').click();
  await button(page, 'Recomeçar do zero').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sim, recomeçar' }).click();
  await expect(main(page)).toContainText('Assistir mais 20 min');

  await button(page, 'Editar desafio').click();
  await button(page, 'Encerrar desafio').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sim, encerrar' }).click();
  await expect(main(page).getByRole('listitem')).toHaveCount(2);
  await button(page, 'Criar desafio').click();
  await expect(page.getByRole('heading', { name: 'Crie um novo desafio' })).toBeVisible();
});

test('objetivos: ao cumprir todas as metas, mostra a conclusão', async ({ page }) => {
  await openApp(page);
  await createChallenge(page, 'Do zero', async () => {
    await page.getByLabel('Nome do desafio').fill('Um dia só');
    await page.getByLabel('Quantos dias').fill('1');
    await page.getByLabel('Total de horas').fill('1');
  });
  await button(page, 'Registrar tempo').click();
  await page.getByLabel('Filme ou série').fill('Show');
  await page.getByLabel('Quanto tempo').fill('60');
  await button(page, 'Salvar').click();
  await expect(page.getByRole('heading', { name: 'Você concluiu: Um dia só' })).toBeVisible();
});

test('objetivos: avisos, dia em branco, resumo da semana e marco', async ({ page }) => {
  // Quarta-feira; a semana anterior vai de 29/11 a 5/12
  await page.clock.install({ time: new Date('2026-12-09T12:00:00-03:00') });
  await openApp(page);
  await createChallenge(page, 'Desafio dos 100 dias', async () => {
    await page.getByLabel('Começa em').fill('2026-12-01');
    await page.getByLabel('Quantos dias').fill('20');
    await page.getByLabel('Dia 5').fill('Jantar fora');
  });
  await expect(main(page)).toContainText('Recompensa: Jantar fora');
  for (const day of ['01', '02', '05', '07']) {
    const at = new Date(`2026-12-${day}T20:00:00-03:00`).getTime();
    await writeRow(page, 'watchSessions', {
      id: day, title: 'Show', kind: 'movie', place: 'tv', source: 'manual', date: `2026-12-${day}`, minutes: 60, createdAt: at, updatedAt: at
    });
  }
  await page.reload();
  await goTo(page, 'Objetivos');

  await button(page, /pontos pedem sua atenção/).click();
  await expect(main(page)).toContainText('As frases estão atrás do ritmo');
  await expect(main(page)).toContainText('O app não altera nada sozinho');
  await button(page, 'Voltar').click();

  await button(page, /O resumo da sua semana está pronto/).click();
  await expect(main(page)).toContainText('3 de 5 dias contaram');
  await button(page, 'Voltar ao desafio').click();
  await expect(button(page, /O resumo da sua semana está pronto/)).toHaveCount(0);

  await expect(main(page)).toContainText('Ontem ficou em branco');
  await button(page, 'Assisti, mas não registrei').click();
  await page.getByLabel('Ou escreva outro título').fill('Show');
  await button(page, 'Filme').last().click();
  await page.getByLabel('Quanto tempo').fill('60');
  await button(page, 'Salvar').click();

  await expect(main(page)).toContainText('Um quarto do caminho');
  await expect(main(page)).toContainText('Jantar fora');
  await button(page, 'Continuar').click();
  await page.reload();
  await goTo(page, 'Objetivos');
  await expect(main(page)).toContainText('10 é o próximo marco');
});
