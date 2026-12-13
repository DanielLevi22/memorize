import { chromium, expect, test, type Page } from '@playwright/test';
import path from 'node:path';

/** Imita o que a página da Netflix oferece: estado do player, dados do episódio e legenda. */
const player = `<!doctype html><body><video></video>
<div class="player-timedtext"><div class="player-timedtext-text-container"><span>That was</span><br><span>close.</span></div></div>
<script>
  const t = Number(new URLSearchParams(location.search).get('t'));
  const session = { videoId: 102, currentTime: (t || 900) * 1000, duration: 2600000, playing: true, paused: false };
  setInterval(() => { if (session.playing) session.currentTime += 100; }, 100);
  window.netflix = { appContext: { state: { playerApp: {
    getState: () => ({ videoPlayer: { playbackStateBySessionId: { s1: session } } }),
    getAPI: () => ({ videoPlayer: { getVideoPlayerBySessionId: id => ({ seek: ms => { if (id === 's1') session.currentTime = ms; } }) } })
  } } } };
</script>`;
const metadata = { video: {
  type: 'show', title: 'The Blacklist', currentEpisode: 101,
  seasons: [{ seq: 1, episodes: [{ id: 101, seq: 1, title: 'Pilot' }, { id: 102, seq: 2, title: 'The Freelancer' }] }]
} };

test('extensão: lê o episódio, volta a cena e troca dados com o Memorize', async ({ baseURL }, info) => {
  const extension = path.resolve('extensao');
  // O Chrome comum não aceita mais carregar extensões por linha de comando; o Chromium do Playwright aceita
  const context = await chromium.launchPersistentContext(info.outputPath('perfil'), {
    channel: 'chromium', args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  try {
    await context.route('https://www.netflix.com/**', route => route.request().url().includes('/metadata')
      ? route.fulfill({ json: metadata })
      : route.fulfill({ contentType: 'text/html', body: player }));
    const netflix = await context.newPage();
    await netflix.goto('https://www.netflix.com/watch/102');
    const panel = netflix.getByRole('region', { name: 'Teste do Memorize' });
    await expect(panel).toContainText('✓ Série e episódio: The Blacklist, T1 E2 (The Freelancer)');
    await expect(panel).toContainText('✓ Legenda: That was close.');
    await panel.getByRole('button', { name: 'Voltar 10 s' }).click();
    await expect(panel).toContainText('✓ Voltar 10 s: funcionou');

    const app = await context.newPage();
    await app.goto(baseURL!);
    const received = (page: Page) => page.evaluate(() => new Promise<any>(resolve => {
      window.addEventListener('message', e => { if (e.data?.memorize === 'watching') resolve(e.data.value); });
      window.postMessage({ memorize: 'hello' }, location.origin);
      window.postMessage({ memorize: 'goals', value: '12 de 20 frases' }, location.origin);
    }));
    expect(await received(app)).toMatchObject({ title: 'The Blacklist', season: 1, episode: 2, videoId: '102' });
    await expect(panel).toContainText('Metas do Memorize: 12 de 20 frases');

    await panel.getByRole('button', { name: 'Testar link com minuto' }).click();
    await expect(panel).toContainText('✓ Link com minuto: pedido 2:00, abriu em 2:0');
  } finally {
    await context.close();
  }
});
