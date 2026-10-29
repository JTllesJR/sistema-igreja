// `pnpm demo` / `pnpm demo:ver`: os testes de ponta a ponta no banco do `pnpm dev` (modo demonstração do
// playwright.config.ts). Liga o modo pelo ambiente e repassa os argumentos (ex.: --headed, --project).
import { spawnSync } from 'node:child_process';

const result = spawnSync(
  'pnpm',
  ['exec', 'playwright', 'test', ...process.argv.slice(2)],
  {
    stdio: 'inherit',
    // No Windows o pnpm é um .cmd: só roda pelo shell. Os argumentos são do próprio comando, sem entrada externa.
    shell: process.platform === 'win32',
    env: { ...process.env, E2E_DEMO: '1' },
  },
);
process.exitCode = result.status ?? 1;
