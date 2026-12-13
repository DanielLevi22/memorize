import { chromium, expect, test as base, type BrowserContext } from '@playwright/test';
import { createHash } from 'node:crypto';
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
  // Um tom baixinho no lugar da voz, ligado só enquanto a legenda está na tela
  window.speak = (text, ms) => {
    const box = document.querySelector('.player-timedtext');
    box.innerHTML = '<div class="player-timedtext-text-container"><span>' + text + '</span></div>';
    window.volume.gain.value = 0.02;
    setTimeout(() => { box.innerHTML = ''; window.volume.gain.value = 0.0005; }, ms);
  };
  window.startSound = () => {
    const context = new AudioContext();
    const tone = context.createOscillator();
    window.volume = context.createGain();
    window.volume.gain.value = 0.0005;
    tone.connect(window.volume).connect(context.destination);
    tone.start();
  };
  window.netflix = { appContext: { state: { playerApp: {
    getState: () => ({ videoPlayer: { playbackStateBySessionId: { s1: session } } }),
    getAPI: () => ({ videoPlayer: { getVideoPlayerBySessionId: () => ({ getTimedTextTrack: () => ({ bcp47: language }) }) } })
  } } } };
</script>`;
const metadata = { video: {
  id: 100, type: 'show', title: 'Bones', currentEpisode: 101,
  seasons: [{ seq: 1, episodes: [{ id: 101, seq: 1 }, { id: 103, seq: 3 }] }]
} };

/** O Chrome calcula o id de uma extensão carregada de uma pasta a partir do caminho dela. */
const extensionId = (folder: string) => {
  const bytes = process.platform === 'win32' ? Buffer.from(folder[0].toUpperCase() + folder.slice(1), 'utf16le') : Buffer.from(folder);
  return [...createHash('sha256').update(bytes).digest('hex').slice(0, 32)].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
};

const test = base.extend<{ browserWithExtension: BrowserContext }>({
  browserWithExtension: async ({ baseURL }, provide, info) => {
    const extension = path.resolve('extensao');
    // O Chrome comum não aceita mais carregar extensões por linha de comando; o Chromium do Playwright aceita
    const context = await chromium.launchPersistentContext(info.outputPath('perfil'), {
      channel: 'chromium', baseURL, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', serviceWorkers: 'allow',
      // Mudo, o Chromium entrega silêncio para quem capta a aba
      ignoreDefaultArgs: ['--mute-audio'],
      args: [
        `--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--autoplay-policy=no-user-gesture-required',
        // O clique no botão da barra, que autoriza captar a aba, não pode ser feito por teste
        `--allowlisted-extension-id=${extensionId(extension)}`
      ]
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

const clickToolbar = async (context: BrowserContext) => {
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  await worker.evaluate(async () => {
    const { chrome } = globalThis as any;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.action.onClicked.dispatch(tab);
  });
};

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
  await expect(netflix.getByRole('status')).toContainText('Frase guardada');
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
  test.setTimeout(90_000);
  const netflix = await context.newPage();
  await netflix.goto('https://www.netflix.com/watch/999');
  await netflix.mouse.move(200, 200);
  await netflix.getByRole('button', { name: /Abrir painel/ }).click();
  const panel = netflix.getByRole('region', { name: 'Memorize' });
  await expect(panel).toContainText('Abra o Memorize neste navegador uma vez');

  const app = await context.newPage();
  await openApp(app);
  await expect(panel).toContainText('Nenhum desafio');

  // Sem desafio também dá para pedir as frases do episódio; só falta a meta para guardar sozinho
  await panel.getByLabel('Separar frases para mim').check();
  await expect(panel.getByLabel('Guardar sozinho até a meta')).toBeDisabled();
  await netflix.goto('https://www.netflix.com/watch/103');
  await netflix.evaluate(() => { document.querySelector('.player-timedtext')!.innerHTML = ''; (window as any).startSound(); });
  await netflix.waitForTimeout(1500);
  await netflix.evaluate(() => (window as any).speak('I ran out of patience.', 900));
  await netflix.waitForTimeout(1500);
  await netflix.evaluate(() => { (window as any).session.currentTime = 2_570_000; });
  await netflix.getByRole('button', { name: 'Escolher', exact: true }).click();
  await netflix.getByRole('checkbox', { name: /I ran out of patience/ }).check();
  await netflix.screenshot({ path: test.info().outputPath('sem-desafio.png') });
  await netflix.getByRole('button', { name: 'Guardar 1 frase' }).click();
  await expect.poll(async () => (await readTable(app, 'texts')).find(t => t.title === 'T1 E3')?.lines.length, { timeout: 30_000 }).toBe(1);
  await netflix.goto('https://www.netflix.com/watch/999');
  await netflix.mouse.move(200, 200);
  await netflix.getByRole('button', { name: /Abrir painel/ }).click();
  await panel.screenshot({ path: test.info().outputPath('painel-sem-desafio.png') });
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

test('extensão: guardar várias frases seguidas pelo círculo', async ({ browserWithExtension: context }) => {
  const netflix = await context.newPage();
  await netflix.goto('https://www.netflix.com/watch/103');
  await netflix.mouse.move(200, 200);
  const show = (text: string) => netflix.evaluate(t => { document.querySelector('.player-timedtext-text-container')!.textContent = t; }, text);
  const saved = async () => (context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')).evaluate(async () =>
    Object.entries(await (globalThis as any).chrome.storage.local.get(null)).filter(([key]) => key.startsWith('phrase:')).map(([, p]: any) => p.text).sort());
  const quick = netflix.locator('#memorize-extensao .quick');
  await expect(quick).toBeEnabled();
  await quick.click();
  await expect(netflix.getByRole('status')).toContainText('Frase guardada sem o áudio: “That was close.” Para levar a voz do personagem, clique no ícone');

  // A barra de espaço continua sendo o atalho de pausar da Netflix, e não outro clique no botão
  await show('We need to go.');
  await netflix.waitForTimeout(300);
  await netflix.keyboard.press('Space');
  expect(await netflix.evaluate(() => (window as any).shortcuts)).toEqual([' ']);
  expect(await saved()).toEqual(['That was close.']);

  // O botão volta logo ao normal, mesmo com o aviso de desfazer ainda na tela
  await expect(quick).not.toHaveClass(/saved/, { timeout: 2500 });
  await expect(netflix.getByRole('button', { name: 'Desfazer' })).toBeVisible();
  await quick.click();
  await expect(netflix.getByRole('status')).toHaveText('Frase guardada sem o áudio: “We need to go.”Desfazer');
  await quick.click();
  await expect(netflix.getByRole('status')).toContainText('Esta fala já está guardada');
  expect(await saved()).toEqual(['That was close.', 'We need to go.']);
});

test('extensão: sem desafio, a voz original também vai e toca na Leitura', async ({ browserWithExtension: context }) => {
  test.setTimeout(90_000);
  const app = await context.newPage();
  await app.addInitScript(() => {
    (window as any).heard = 0;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { this.addEventListener('ended', () => { (window as any).heard++; }); return play.call(this); };
  });
  await openApp(app);

  const netflix = await context.newPage();
  await netflix.goto('https://www.netflix.com/watch/103');
  await netflix.evaluate(() => { document.querySelector('.player-timedtext')!.innerHTML = ''; (window as any).startSound(); });
  await netflix.mouse.move(200, 200);
  await expect(netflix.getByRole('button', { name: /Abrir painel/ })).toBeVisible();
  await clickToolbar(context);
  const panel = netflix.getByRole('region', { name: 'Memorize' });
  await expect(panel).toContainText('Ligado. As frases da legenda vão com a voz do personagem.');
  await netflix.waitForTimeout(500);
  await netflix.evaluate(() => (window as any).speak('That was close.', 2000));
  const quick = netflix.locator('#memorize-extensao .quick');
  await expect(quick).toBeEnabled();
  await quick.click();
  await expect(netflix.getByRole('status')).toContainText('Frase guardada com o áudio: “That was close.”');
  await expect.poll(async () => (await readTable(app, 'sceneAudios')).length, { timeout: 30_000 }).toBe(1);

  await app.bringToFront();
  await goTo(app, 'Leitura');
  await app.getByText('Bones', { exact: true }).first().click();
  await app.getByText('T1 E3', { exact: true }).first().click();
  await expect(app.getByText('Voz original')).toBeVisible();
  await app.screenshot({ path: test.info().outputPath('leitura.png') });
  // Toca de verdade, até o fim, nas duas abas
  const heard = () => app.evaluate(() => (window as any).heard);
  await app.getByTitle('Ouvir a voz original').click();
  await expect.poll(heard).toBe(1);
  await app.getByRole('button', { name: 'Texto + Áudio' }).first().click();
  await app.locator('[data-line-index="0"]').click();
  await expect.poll(heard).toBe(2);
});

test('extensão: a frase vai com a voz original até o cartão', async ({ browserWithExtension: context }) => {
  test.setTimeout(90_000);
  const app = await context.newPage();
  await app.addInitScript(() => {
    (window as any).played = [];
    HTMLMediaElement.prototype.play = async function () { (window as any).played.push(this.src); };
  });
  await openApp(app);
  await goTo(app, 'Objetivos');
  await app.getByRole('button', { name: /: Desafio dos 100 dias/ }).click();
  await app.getByRole('button', { name: 'Conferir desafio' }).click();
  await app.getByRole('button', { name: 'Começar desafio' }).click();

  const netflix = await context.newPage();
  await netflix.goto('https://www.netflix.com/watch/103');
  await netflix.evaluate(() => { document.querySelector('.player-timedtext')!.innerHTML = ''; (window as any).startSound(); });
  await netflix.mouse.move(200, 200);
  await expect(netflix.getByRole('button', { name: /Abrir painel/ })).toBeVisible();
  await clickToolbar(context);
  const panel = netflix.getByRole('region', { name: 'Memorize' });
  await expect(panel).toContainText('Ligado. As frases da legenda vão com a voz do personagem.');
  await netflix.waitForTimeout(500);

  await netflix.evaluate(() => (window as any).speak('That was close.', 2000));
  await panel.getByRole('button', { name: 'Guardar frase' }).click();
  await expect(netflix.getByRole('status')).toContainText('Frase guardada com o áudio');

  // Outra frase escrita à mão não leva o áudio da fala que estava na tela
  await panel.getByLabel('Frase', { exact: true }).fill('We will find it.');
  await panel.getByRole('button', { name: 'Guardar frase' }).click();
  await expect(netflix.getByRole('status')).toContainText('Frase guardada sem o áudio: “We will find it.”');

  await expect.poll(async () => (await readTable(app, 'sceneAudios')).length, { timeout: 30_000 }).toBe(1);
  const clip = await app.evaluate(() => new Promise<{ seconds: number; loudTenths: number }>((resolve, reject) => {
    const open = indexedDB.open('MemorizeDatabase');
    open.onsuccess = () => {
      const rows = open.result.transaction('sceneAudios').objectStore('sceneAudios').getAll();
      rows.onsuccess = async () => {
        open.result.close();
        try {
          const buffer = await new AudioContext().decodeAudioData(await rows.result[0].audio.arrayBuffer());
          const samples = buffer.getChannelData(0);
          const size = buffer.sampleRate / 10;
          let loudTenths = 0;
          for (let i = 0; i + size <= samples.length; i += size) if (samples.slice(i, i + size).some(v => v > 0.01)) loudTenths++;
          resolve({ seconds: buffer.duration, loudTenths });
        } catch (err) { reject(err); }
      };
    };
  }));
  // A fala inteira, com uma folga pequena em volta
  expect(clip.loudTenths).toBeGreaterThanOrEqual(18);
  expect(clip.seconds).toBeLessThan(3.5);

  // Desligar devolve a frase sem áudio
  await panel.getByRole('button', { name: 'Desligar áudio' }).click();
  await expect(panel).toContainText('Desligado. Para ligar');

  await app.bringToFront();
  await expect.poll(async () => (await readTable(app, 'notes')).filter(n => n.id.startsWith('mined-')).length, { timeout: 20_000 }).toBe(2);
  await goTo(app, 'Baralhos');
  // A ordem dos baralhos varia: o menu é o da linha do desafio
  await app.locator('main').getByText('Desafio dos 100 dias', { exact: true }).locator('xpath=ancestor::div[.//button[contains(., "⚙️")]][1]').getByRole('button', { name: '⚙️' }).click();
  await app.getByRole('button', { name: 'Estudar (2)' }).click();
  await app.getByRole('button', { name: 'Iniciar Estudo' }).click();
  await expect(app.getByRole('heading', { name: 'That was close.' })).toBeVisible();
  await expect.poll(() => app.evaluate(() => (window as any).played)).toEqual([expect.stringMatching(/^blob:/)]);
});

test('extensão: separa as frases do episódio, pergunta no fim ou guarda sozinha', async ({ browserWithExtension: context }) => {
  test.setTimeout(120_000);
  const app = await context.newPage();
  await openApp(app);
  await goTo(app, 'Objetivos');
  await app.getByRole('button', { name: /: Desafio dos 100 dias/ }).click();
  await app.getByRole('button', { name: 'Conferir desafio' }).click();
  await app.getByRole('button', { name: 'Começar desafio' }).click();

  const netflix = await context.newPage();
  const say = async (...lines: string[]) => {
    for (const line of lines) {
      await netflix.evaluate(text => (window as any).speak(text, 900), line);
      await netflix.waitForTimeout(1150);
    }
  };
  const openEpisode = async (id: number) => {
    await netflix.goto(`https://www.netflix.com/watch/${id}`);
    await netflix.evaluate(() => { document.querySelector('.player-timedtext')!.innerHTML = ''; (window as any).startSound(); });
    await netflix.mouse.move(200, 200);
    await expect(netflix.getByRole('button', { name: /Abrir painel/ })).toBeVisible();
    await netflix.waitForTimeout(1000);
  };
  const goToCredits = () => netflix.evaluate(() => { (window as any).session.currentTime = 2_570_000; });
  const texts = async () => (await readTable(app, 'minedSentences')).map(s => s.originalText).sort();

  await openEpisode(103);
  await clickToolbar(context);
  const panel = netflix.getByRole('region', { name: 'Memorize' });
  await expect(panel).toContainText('Ligado. As frases da legenda');
  // Com o som da aba sendo captado, o toque das metas sai pelo gravador
  expect(await context.serviceWorkers()[0].evaluate(() => (globalThis as any).chrome.runtime.sendMessage({ target: 'gravador', type: 'chime', all: true }))).toEqual({ played: true });
  await panel.getByLabel('Separar frases para mim').check();
  await expect(panel.getByLabel('Perguntar quais guardar')).toBeChecked();
  await panel.screenshot({ path: test.info().outputPath('painel.png') });
  await panel.getByRole('button', { name: 'Fechar', exact: true }).click();

  await say('Yeah.', 'I ran out of patience.', 'We need to figure this', 'out before tonight.', 'She turned down the offer twice.');
  await netflix.waitForTimeout(3500);
  await goToCredits();
  await expect(netflix.getByRole('status')).toContainText('Separei 3 frases de Bones, T1 E3');
  expect(await texts()).toEqual([]);
  await netflix.getByRole('button', { name: 'Escolher', exact: true }).click();
  const choice = netflix.getByRole('region', { name: 'Frases separadas' });
  await expect(choice).toContainText('Com as marcadas, chega a 3.');
  await expect(choice.getByRole('button', { name: /^Ouvir/ })).toHaveCount(3);
  await choice.getByRole('button', { name: 'Ouvir “I ran out of patience.”' }).click();
  await choice.getByRole('checkbox', { name: /She turned down/ }).uncheck();
  await netflix.screenshot({ path: test.info().outputPath('escolha.png') });
  await choice.getByRole('button', { name: 'Guardar 2 frases' }).click();
  await expect(netflix.getByRole('status')).toContainText('2 frases guardadas');

  // O mesmo caminho de sempre: Leitura e baralho, com a voz, e nada parado na Mineração
  await expect.poll(texts, { timeout: 30_000 }).toEqual(['I ran out of patience.', 'We need to figure this out before tonight.']);
  expect((await readTable(app, 'texts')).find(t => t.title === 'T1 E3').lines).toHaveLength(2);
  await expect.poll(async () => (await readTable(app, 'sceneAudios')).length, { timeout: 15_000 }).toBe(2);

  // Sozinha: guarda sem perguntar, e deixar para depois espera no painel
  await openEpisode(101);
  await netflix.getByRole('button', { name: /Abrir painel/ }).click();
  await panel.getByLabel('Guardar sozinho até a meta').check();
  await panel.getByRole('button', { name: 'Fechar', exact: true }).click();
  await say('You should calm down now.');
  await goToCredits();
  await expect(netflix.getByRole('status')).toContainText('1 frase guardada');
  await netflix.getByRole('button', { name: 'Desfazer' }).click();
  await netflix.getByRole('button', { name: /Abrir painel/ }).click();
  await panel.getByRole('button', { name: 'Escolher de Bones, T1 E1' }).click();
  await choice.getByRole('button', { name: 'Descartar' }).click();
  await expect(choice).toBeHidden();
  expect(await texts()).toHaveLength(2);
});
