import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/*
 * Testes de ponta a ponta (ADR 0022): uma SEGUNDA instância (API na 3100, web na 5175) contra o banco de TESTE, sem tocar no
 * `pnpm dev` de quem desenvolve. `pnpm e2e:ver` mostra o Chrome e vai devagar; `pnpm e2e:ui` abre o modo interativo.
 */
const root = fileURLToPath(new URL('../..', import.meta.url));
if (existsSync(`${root}.env`)) process.loadEnvFile(`${root}.env`);

const testDatabaseUrl = process.env['TEST_DATABASE_URL'];
if (!testDatabaseUrl) {
  throw new Error('Defina TEST_DATABASE_URL no .env (veja .env.example).');
}
// Mesma trava dos testes de integração: nunca rodar contra um banco com dados reais.
if (!new URL(testDatabaseUrl).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL precisa apontar para um banco "_test".');
}

// Com a janela aberta (`pnpm e2e:ver`), cada ação espera um pouco para dar tempo de acompanhar. Os workers herdam o env.
const headed = process.argv.includes('--headed');
if (headed) process.env['E2E_SLOWMO'] ??= '1200';

const API_URL = 'http://localhost:3100';
const WEB_URL = 'http://localhost:5175';

export default defineConfig({
  testDir: './e2e',
  // Um fluxo só, em série: o Tesoureiro pede, a Diretoria decide.
  workers: 1,
  fullyParallel: false,
  // Com folga para a espera do limite de login (ver loginAs) e, com a janela aberta, para a câmera lenta.
  timeout: headed ? 900_000 : 240_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: WEB_URL,
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // `E2E_SLOWMO` (ms) deixa cada ação mais lenta; dá para ajustar: E2E_SLOWMO=1000 pnpm e2e:ver.
    launchOptions: { slowMo: Number(process.env['E2E_SLOWMO'] ?? 0) },
  },
  projects: [
    { name: 'semente', testMatch: /seed\.setup\.ts/ },
    {
      name: 'financeiro',
      testMatch: /financeiro\.e2e\.ts/,
      dependencies: ['semente'],
    },
    // Cada fatia nova entra como um projeto que parte do que o anterior deixou no banco.
    {
      name: 'inicio',
      testMatch: /inicio\.e2e\.ts/,
      dependencies: ['financeiro'],
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @igreja/api dev',
      cwd: root,
      url: `${API_URL}/health`,
      timeout: 180_000,
      reuseExistingServer: true,
      env: {
        DATABASE_URL: testDatabaseUrl,
        PORT: '3100',
        CORS_ORIGINS: WEB_URL,
        // O teste faz em minutos o que uma pessoa faz em uma hora: o limite por IP (ADR 0011) sobe só aqui.
        THROTTLE_LIMIT: '100000',
      },
    },
    {
      command: 'pnpm exec vite --port 5175 --strictPort',
      url: WEB_URL,
      timeout: 60_000,
      reuseExistingServer: true,
      env: { VITE_API_URL: API_URL },
    },
  ],
});
