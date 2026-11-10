// `pnpm homologacao`: o sistema na REDE DE CASA, para outra pessoa testar antes da produção (ADR 0028). Roda nesta
// máquina, num banco só da homologação (`igreja_homologacao`), e a outra pessoa abre pelo navegador do computador ou do
// celular dela, no endereço que este script mostra. Nada vai para a internet.
//
//   pnpm homologacao                   descobre o IP desta máquina na rede
//   pnpm homologacao --ip 192.168.0.10 usa o IP informado (se houver mais de uma rede)
import { execFileSync, execSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const apiDir = `${root}apps/api`;
const API_PORT = 3300;
const WEB_PORT = 4173;
const LOGINS = `${root}homologacao-logins.md`;
const CHURCH = 'Igreja de Homologação';

const fromEnvFile = (key) =>
  readFileSync(`${root}.env`, 'utf8')
    .split(/\r?\n/)
    .find((line) => line.startsWith(`${key}=`))
    ?.slice(key.length + 1)
    .trim();

/** O IPv4 desta máquina na rede de casa (faixas privadas). Com mais de uma, use --ip. */
function lanAddress() {
  const flag = process.argv.indexOf('--ip');
  if (flag > -1) return process.argv[flag + 1];
  // Placas virtuais (WSL e Docker, Hyper-V, VirtualBox) não são a rede de casa; e 192.168 é a faixa típica de roteador.
  const candidates = Object.entries(networkInterfaces())
    .filter(
      ([name]) => !/vEthernet|WSL|Hyper-V|VirtualBox|VMware|Docker/i.test(name),
    )
    .flatMap(([, list]) => list ?? [])
    .filter(
      (i) =>
        i.family === 'IPv4' &&
        !i.internal &&
        /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
    )
    .map((i) => i.address)
    .sort(
      (a, b) =>
        Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')),
    );
  if (candidates.length === 0) {
    throw new Error(
      'Não achei o IP desta máquina na rede. Use --ip <endereço>.',
    );
  }
  if (candidates.length > 1) {
    console.log(
      `Mais de uma rede (${candidates.join(', ')}); usando ${candidates[0]}. Troque com --ip.`,
    );
  }
  return candidates[0];
}

const devUrl = fromEnvFile('DATABASE_URL');
if (!devUrl) throw new Error('DATABASE_URL ausente no .env');
// Mesmo PostgreSQL do `pnpm db:up`, outro banco: o que a pessoa testa não se mistura com o desenvolvimento.
const databaseUrl = devUrl.replace(/\/[^/?]+(\?|$)/, '/igreja_homologacao$1');
const ip = lanAddress();
const apiUrl = `http://${ip}:${API_PORT}`;
const webUrl = `http://${ip}:${WEB_PORT}`;
const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  PORT: String(API_PORT),
  CORS_ORIGINS: `${webUrl},http://localhost:${WEB_PORT}`,
  // HTTP na rede de casa: fora de `development`, o cookie de sessão sai "Secure" e o navegador o descarta (ADR 0028).
  NODE_ENV: 'development',
  VITE_API_URL: apiUrl,
};
// Comandos fixos, sem entrada externa; pelo shell porque o pnpm é um .cmd no Windows.
const run = (command, cwd = root) =>
  execSync(command, { cwd, env, stdio: 'inherit' });
const cli = (args, input) =>
  execFileSync('node', ['--env-file=../../.env', 'dist/cli.js', ...args], {
    cwd: apiDir,
    env,
    input,
    encoding: 'utf8',
  });

console.log(
  '\n1/4 Banco da homologação (cria na primeira vez; aplica as migrations novas)',
);
run('pnpm exec prisma migrate deploy', apiDir);

console.log(
  '\n2/4 Compilando a API e a tela (a tela já sabe o endereço da API na rede)',
);
run('pnpm turbo run build --filter=@igreja/api');
run(
  'pnpm --filter @igreja/web exec vite build --outDir dist-homologacao --emptyOutDir',
);

console.log('\n3/4 Igreja e administrador da homologação');
// A listagem traz o id (UUID) de cada igreja; sem nenhum, o banco é novo. ("Nenhuma igreja" sai na saída de erro.)
if (!/[0-9a-f]{8}-[0-9a-f]{4}-/.test(cli(['list-organizations']))) {
  const organizationId = /organizationId: (\S+)/.exec(
    cli(['create-organization', '--name', CHURCH]),
  )?.[1];
  const email = 'admin@homologacao.local';
  const password = randomBytes(12).toString('base64url');
  cli(
    [
      'create-administrator',
      '--organization',
      organizationId,
      '--email',
      email,
      '--name',
      'Administrador da Homologação',
      '--password-stdin',
    ],
    password,
  );
  // Fica só nesta máquina (.gitignore), como o demo-logins.md: tem senha.
  writeFileSync(
    LOGINS,
    `# Homologação (pnpm homologacao)\n\nEndereço: ${webUrl}\n\n- Igreja: ${CHURCH}\n- E-mail: \`${email}\`\n- Senha: \`${password}\`\n\nEntre como administrador e cadastre a pessoa que vai testar, com o papel que ela vai usar.\n`,
  );
  console.log(`Criados. O login do administrador está em ${LOGINS}`);
} else {
  console.log(
    existsSync(LOGINS)
      ? `Já existe. O login do administrador está em ${LOGINS}`
      : 'Já existe uma igreja neste banco.',
  );
}

console.log('\n4/4 Subindo a API e a tela');
const api = spawn('node', ['--env-file=../../.env', 'dist/main.js'], {
  cwd: apiDir,
  env,
  stdio: 'inherit',
});
const web = spawn(
  'pnpm',
  [
    '--filter',
    '@igreja/web',
    'exec',
    'vite',
    'preview',
    '--host',
    '0.0.0.0',
    '--port',
    String(WEB_PORT),
    '--strictPort',
    '--outDir',
    'dist-homologacao',
  ],
  { cwd: root, env, stdio: 'inherit', shell: process.platform === 'win32' },
);
setTimeout(() => {
  console.log(
    `\n  Pronto. No outro computador ou no celular (mesmo Wi-Fi), abra:\n\n      ${webUrl}\n\n  Nesta máquina também: http://localhost:${WEB_PORT}\n  Para parar: Ctrl+C.\n`,
  );
}, 4000);
for (const child of [api, web]) {
  child.on('exit', (code) => {
    api.kill();
    web.kill();
    process.exit(code ?? 0);
  });
}
