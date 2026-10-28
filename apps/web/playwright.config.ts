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

// Para assistir (`pnpm e2e:ver`, com `--headed`, e o modo interativo `--ui`): cada ação espera antes de acontecer, para dar
// tempo de acompanhar no Chrome. Padrão de 2,5 s; `E2E_SLOWMO` (em ms) muda. Os workers não recebem os argumentos da linha de
// comando, só o env: por isso o padrão é guardado nele aqui, no processo principal.
if (process.argv.includes('--headed') || process.argv.includes('--ui')) {
  process.env['E2E_SLOWMO'] ??= '2500';
}
const slowMo = Number(process.env['E2E_SLOWMO'] ?? 0);

const API_URL = 'http://localhost:3100';
const WEB_URL = 'http://localhost:5175';

export default defineConfig({
  testDir: './e2e',
  // Um fluxo só, em série: o Tesoureiro pede, a Diretoria decide.
  workers: 1,
  fullyParallel: false,
  // Com folga para a espera do limite de login (ver loginAs) e, com a janela aberta, para a câmera lenta.
  timeout: slowMo > 0 ? 1_800_000 : 240_000,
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
    launchOptions: { slowMo },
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
    {
      name: 'membros',
      testMatch: /membros\.e2e\.ts/,
      dependencies: ['inicio'],
    },
    {
      name: 'administracao',
      testMatch: /administracao\.e2e\.ts/,
      dependencies: ['membros'],
    },
    {
      name: 'agenda',
      testMatch: /agenda\.e2e\.ts/,
      dependencies: ['administracao'],
    },
    {
      name: 'ebd',
      testMatch: /ebd\.e2e\.ts/,
      dependencies: ['agenda'],
    },
    {
      name: 'usuario-membro',
      testMatch: /usuario-membro\.e2e\.ts/,
      dependencies: ['ebd'],
    },
    // Por último: audita todas as telas já com os dados das fatias.
    {
      name: 'acessibilidade',
      testMatch: /acessibilidade\.e2e\.ts/,
      dependencies: ['usuario-membro'],
    },
  ],
  webServer: [
    {
      // Sem `--watch`: num teste não há o que recarregar, e assim a API não reinicia no meio quando o `pnpm dev` de quem
      // desenvolve recompila a mesma pasta `dist`. O `.env` já foi carregado acima e chega pelo ambiente.
      command: 'pnpm --filter @igreja/api exec nest start',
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
