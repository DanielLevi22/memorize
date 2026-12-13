import { chromium, expect, test as base, type BrowserContext } from '@playwright/test';
import path from 'node:path';
import { goTo, openApp, readTable } from './helpers';

/** Imita o que a página da Netflix oferece: estado do player, legenda e atalhos de teclado. */
const player = `<!doctype html><body><video></video>
<div class="player-timedtext"><div class="player-timedtext-text-container"><span>[door opens]</span><br><span>That was close.</span></div></div>
<script>
  window.session = { videoId: Number(location.pathname.split('/')[2]), currentTime: 900000, duration: 2600000, playing: true, paused: false };
  window.language = 'en';
  window.shortcuts = [];
  document.addEventListener('keydown', e => shortcuts.push(e.key));
  setInterval(() => { if (session.playing) session.currentTime += 100; }, 100);
  window.netflix = { appContext: { state: { playerApp: {
    getState: () => ({ videoPlayer: { playbackStateBySessionId: { s1: session } } }),
    getAPI: () => ({ videoPlayer: { getVideoPlayerBySessionId: () => ({ getTimedTextTrack: () => ({ bcp47: language }) }) } })
  } } } };
</script>`;
const metadata = { video: {
  id: 100, type: 'show', title: 'Bones', currentEpisode: 101,
  seasons: [{ seq: 1, episodes: [{ id: 101, seq: 1 }, { id: 103, seq: 3 }] }]
} };

const test = base.extend<{ browserWithExtension: BrowserContext }>({
  browserWithExtension: async ({ baseURL }, provide, info) => {
    const extension = path.resolve('extensao');
    // O Chrome comum não aceita mais carregar extensões por linha de comando; o Chromium do Playwright aceita
    const context = await chromium.launchPersistentContext(info.outputPath('perfil'), {
      channel: 'chromium', baseURL, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', serviceWorkers: 'allow',
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
    });
    await context.route('https://api.mymemory.translated.net/**', route =>
      route.fulfill({ json: { responseStatus: 200, responseData: { translatedText: 'Essa foi por pouco.' } } }));
    await context.route('https://www.netflix.com/**', route => {
      const url = route.request().url();
      if (!url.includes('/metadata')) return route.fulfill({ contentType: 'text/html', body: player });
      return url.endsWith('=999') ? route.fulfill({ status: 500 }) : route.fulfill({ json: metadata });
    });
    await provide(context);
    await context.close();
  }
});

test('extensão: tempo e frases vão para o desafio, e as metas aparecem na Netflix', async ({ browserWithExtension: context }) => {
  test.setTimeout(120_000);
  const app = await context.newPage();
  await openApp(app);
  await goTo(app, 'Objetivos');
  await app.getByRole('button', { name: /: Desafio dos 100 dias/ }).click();
  await app.getByLabel('Mínimo para o dia valer').fill('1');
  await app.getByLabel('Ter um dia mínimo').click();
  await app.getByRole('button', { name: 'Conferir desafio' }).click();
  await app.getByRole('button', { name: 'Começar desafio' }).click();
  await expect(app.getByRole('heading', { name: 'Hoje', exact: true })).toBeVisible();

  const netflix = await context.newPage();
  await netflix.goto('https://www.netflix.com/watch/103');
  await netflix.mouse.move(200, 200);
  await netflix.getByRole('button', { name: /0 min · 0 de 10 frases. Abrir painel/ }).click();
  const panel = netflix.getByRole('region', { name: 'Memorize' });
  await expect(panel).toContainText('Contando');
  await expect(panel).toContainText('Vai junto: Bones, T1 E3, aos 15 min.');

  // Guardar e desfazer
  await panel.getByRole('button', { name: 'Guardar frase' }).click();
  await expect(netflix.getByRole('status')).toContainText('Guardada: “That was close.”');
  await expect(panel).toContainText('1 de 10');
  await netflix.getByRole('button', { name: 'Desfazer' }).click();
  await expect(panel).toContainText('0 de 10');

  // Escrever à mão não aciona os atalhos da Netflix
  await panel.getByLabel('Frase', { exact: true }).fill('');
  await panel.getByLabel('Frase', { exact: true }).pressSequentially('We will find it.');
  expect(await netflix.evaluate(() => (window as any).shortcuts)).toEqual([]);
  await panel.getByRole('button', { name: 'Guardar frase' }).click();
  await panel.getByRole('button', { name: 'Guardar frase' }).click();
  await expect(panel).toContainText('2 de 10');
  await expect.poll(async () => (await readTable(app, 'minedSentences')).map(s => [s.originalText, s.media.episode, s.scene.url]).sort(), { timeout: 30_000 })
    .toEqual([['That was close.', 3, 'https://www.netflix.com/watch/103'], ['We will find it.', 3, 'https://www.netflix.com/watch/103']]);
  await expect(panel).toContainText('2 de 10');
  expect((await readTable(app, 'readingCollections')).map(c => c.title)).toContain('Bones');

  // Legenda em outro idioma não vira frase
  await netflix.evaluate(() => { (window as any).language = 'pt-BR'; });
  await expect(panel).toContainText('A legenda não está em inglês');
  await netflix.evaluate(() => { (window as any).language = 'en'; });

  // Um minuto assistido cumpre a meta deste desafio
  await expect(panel).toContainText('O dia já vale', { timeout: 75_000 });
  await netflix.evaluate(() => { (window as any).session.playing = false; });
  await expect(panel).toContainText('Pausado');
  await expect.poll(async () => (await readTable(app, 'watchSessions')).map(s => [s.title, s.season, s.episode, s.source])).toEqual([['Bones', 1, 3, 'extension']]);
  await app.bringToFront();
  await expect(app.locator('main')).toContainText('O dia já vale');

  // Pausar no app interrompe a contagem na Netflix
  await app.getByRole('button', { name: 'Editar desafio' }).click();
  await app.getByRole('button', { name: 'Pausar desafio' }).click();
  await expect(panel).toContainText('Desafio em pausa');
});

test('extensão: avisa sem desafio e pede o nome quando a Netflix não informa', async ({ browserWithExtension: context }) => {
  const netflix = await context.newPage();
  await netflix.goto('https://www.netflix.com/watch/999');
  await netflix.mouse.move(200, 200);
  await netflix.getByRole('button', { name: /Abrir painel/ }).click();
  const panel = netflix.getByRole('region', { name: 'Memorize' });
  await expect(panel).toContainText('Abra o Memorize neste navegador uma vez');

  const app = await context.newPage();
  await openApp(app);
  await expect(panel).toContainText('Nenhum desafio');
  await goTo(app, 'Objetivos');
  await app.getByRole('button', { name: /: Desafio dos 100 dias/ }).click();
  await app.getByRole('button', { name: 'Conferir desafio' }).click();
  await app.getByRole('button', { name: 'Começar desafio' }).click();

  await netflix.bringToFront();
  await expect(panel).toContainText('O que você está assistindo?');
  await panel.getByLabel('Série ou filme').fill('The Long Summer');
  await panel.getByLabel('Tipo').selectOption('movie');
  await panel.getByRole('button', { name: 'Usar neste vídeo' }).click();
  await expect(panel).toContainText('Vai junto: The Long Summer');
  await panel.screenshot({ path: test.info().outputPath('painel.png') });
});
