import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/*
 * Testes de ponta a ponta (ADR 0022): uma SEGUNDA instância (API na 3100, web na 5175) contra o banco de TESTE, sem tocar no
 * `pnpm dev` de quem desenvolve. `pnpm e2e:ver` mostra o Chrome e vai devagar; `pnpm e2e:ui` abre o modo interativo.
 */
const root = fileURLToPath(new URL('../..', import.meta.url));
if (existsSync(`${root}.env`)) process.loadEnvFile(`${root}.env`);

/*
 * Dois modos. TESTE (padrão): o banco de teste, que é o de sempre. DEMONSTRAÇÃO (`pnpm demo`, que liga `E2E_DEMO=1`): o
 * banco do `pnpm dev`, para deixar igrejas e pessoas prontas para testar à mão; roda os mesmos testes e ainda cria pessoas
 * nas igrejas que já existem lá (demo-existentes.e2e.ts). Cada modo tem as suas portas, para não pisar no outro.
 */
const demo = process.env['E2E_DEMO'] === '1';
const databaseUrl = process.env[demo ? 'DATABASE_URL' : 'TEST_DATABASE_URL'];
if (!databaseUrl) {
  throw new Error(
    `Defina ${demo ? 'DATABASE_URL' : 'TEST_DATABASE_URL'} no .env (veja .env.example).`,
  );
}
if (demo) {
  // A demonstração escreve no banco de desenvolvimento: só se ele for desta máquina, nunca um banco remoto.
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(databaseUrl).hostname)
  ) {
    throw new Error('A demonstração só roda contra um banco em localhost.');
  }
} else if (!new URL(databaseUrl).pathname.endsWith('_test')) {
  // Mesma trava dos testes de integração: nunca rodar os testes contra um banco com dados reais.
  throw new Error('TEST_DATABASE_URL precisa apontar para um banco "_test".');
}

// Para assistir (`pnpm e2e:ver`, com `--headed`, e o modo interativo `--ui`): cada ação espera antes de acontecer, para dar
// tempo de acompanhar no Chrome. Padrão de 2,5 s; `E2E_SLOWMO` (em ms) muda. Os workers não recebem os argumentos da linha de
// comando, só o env: por isso o padrão é guardado nele aqui, no processo principal.
if (process.argv.includes('--headed') || process.argv.includes('--ui')) {
  process.env['E2E_SLOWMO'] ??= '2500';
}
const slowMo = Number(process.env['E2E_SLOWMO'] ?? 0);

const API_URL = `http://localhost:${demo ? 3200 : 3100}`;
const WEB_URL = `http://localhost:${demo ? 5176 : 5175}`;
// Os workers não recebem os argumentos, só o env: o modo vai para eles por aqui (support.ts e seed.setup.ts leem).
process.env['E2E_DATABASE_URL'] = databaseUrl;
process.env['E2E_API_URL'] = API_URL;
process.env['E2E_RUN_NAME'] = demo ? 'demo-run' : 'run';
process.env['E2E_CHURCH_PREFIX'] = demo ? 'Igreja Demonstração' : 'Igreja E2E';

export default defineConfig({
  testDir: './e2e',
  // Os arquivos da demonstração só existem como projetos no modo demonstração.
  testIgnore: demo ? [] : [/demo-.*\.e2e\.ts/],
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
    // A Cantina é usada quase toda no celular (ADR 0027, item 6): esta fatia roda numa tela de celular.
    {
      name: 'cantina',
      testMatch: /cantina\.e2e\.ts/,
      dependencies: ['usuario-membro'],
      use: { viewport: { width: 375, height: 812 }, hasTouch: true },
    },
    // O tutorial de primeiro acesso (ADR 0030), no celular, com uma pessoa nova da Cantina.
    {
      name: 'tutorial',
      testMatch: /tutorial\.e2e\.ts/,
      dependencies: ['semente'],
      use: { viewport: { width: 375, height: 812 }, hasTouch: true },
    },
    // A foto de perfil (ADR 0029), no celular: só precisa das pessoas da semente.
    {
      name: 'conta-foto',
      testMatch: /conta-foto\.e2e\.ts/,
      dependencies: ['semente'],
      use: { viewport: { width: 375, height: 812 }, hasTouch: true },
    },
    // A importação de membros por planilha (ADR 0031). Depois da Cantina: acrescenta membros, e as fatias anteriores
    // contam os da semente (o início espera dois ativos).
    {
      name: 'importacao',
      testMatch: /importacao\.e2e\.ts/,
      dependencies: ['cantina'],
    },
    // Por último: audita todas as telas já com os dados das fatias.
    {
      name: 'acessibilidade',
      testMatch: /acessibilidade\.e2e\.ts/,
      dependencies: ['importacao'],
    },
    // Só na demonstração: pessoas e dados nas igrejas que já existem, e a anotação dos logins para testar à mão.
    ...(demo
      ? [
          { name: 'existentes', testMatch: /demo-existentes\.e2e\.ts/ },
          {
            name: 'anotacoes',
            testMatch: /demo-anotacoes\.e2e\.ts/,
            dependencies: ['acessibilidade', 'existentes'],
          },
        ]
      : []),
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
        DATABASE_URL: databaseUrl,
        PORT: demo ? '3200' : '3100',
        CORS_ORIGINS: WEB_URL,
        // O teste faz em minutos o que uma pessoa faz em uma hora: o limite por IP (ADR 0011) sobe só aqui.
        THROTTLE_LIMIT: '100000',
      },
    },
    {
      command: `pnpm exec vite --port ${demo ? 5176 : 5175} --strictPort`,
      url: WEB_URL,
      timeout: 60_000,
      reuseExistingServer: true,
      env: { VITE_API_URL: API_URL },
    },
  ],
});
