import { defineConfig } from '@playwright/test';

const port = 4173;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    // O service worker responderia no lugar das respostas simuladas
    serviceWorkers: 'block',
    // No CI usa o Chromium do Playwright; no computador, o Chrome já instalado
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${port} --strictPort`,
    port,
    timeout: 180_000,
    reuseExistingServer: false
  }
});
