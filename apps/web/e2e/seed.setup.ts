import {
  test as setup,
  expect,
  type APIRequestContext,
} from '@playwright/test';
import { execFileSync, execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { API_URL, RUN_FILE, type Person, type RunData } from './support';

/*
 * Semente de cada execução (ADR 0022): uma igreja NOVA, com as pessoas do roteiro. Igreja e administrador pela CLI do
 * operador (como em produção); o resto pela API. Como tudo é separado por igreja (ADR 0003), não há o que apagar.
 */
const apiDir = fileURLToPath(new URL('../../api', import.meta.url));
// O banco do modo: o de TESTE nos testes; o do `pnpm dev` na demonstração (playwright.config.ts confere os dois).
const env = { ...process.env, DATABASE_URL: process.env['E2E_DATABASE_URL']! };
const password = () => randomBytes(18).toString('base64url');

/** A CLI já compilada pela API em execução (`nest start` gera o dist): compilar de novo aqui derrubaria a API. */
function cli(args: string[], input?: string): string {
  return execFileSync('node', ['dist/cli.js', ...args], {
    cwd: apiDir,
    env,
    input,
    encoding: 'utf8',
  });
}

async function call<T>(
  request: APIRequestContext,
  method: 'GET' | 'POST',
  path: string,
  token?: string,
  data?: unknown,
): Promise<T> {
  const response = await request.fetch(`${API_URL}${path}`, {
    method,
    data,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(
    true,
  );
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

const login = async (request: APIRequestContext, email: string, pass: string) =>
  (
    await call<{ accessToken: string }>(
      request,
      'POST',
      '/auth/login',
      undefined,
      {
        email,
        password: pass,
      },
    )
  ).accessToken;

setup('semente: igreja, pessoas e membros', async ({ request }) => {
  // Comando fixo, sem entrada externa; pelo shell porque o pnpm é um .cmd no Windows.
  execSync('pnpm exec prisma migrate deploy', {
    cwd: apiDir,
    env,
    stdio: 'inherit',
  });

  const run = Date.now().toString(36);
  const churchName = `${process.env['E2E_CHURCH_PREFIX'] ?? 'Igreja E2E'} ${run}`;
  const organizationId = /organizationId: (\S+)/.exec(
    cli(['create-organization', '--name', churchName]),
  )?.[1];
  expect(organizationId, 'a CLI não devolveu o id da igreja').toBeTruthy();

  const people = {} as RunData['people'];
  people.ADM = {
    email: `adm.${run}@e2e.test`,
    password: password(),
    name: 'Joel Administrador',
  };
  cli(
    [
      'create-administrator',
      '--organization',
      organizationId!,
      '--email',
      people.ADM.email,
      '--name',
      people.ADM.name,
      '--password-stdin',
    ],
    people.ADM.password,
  );
  const admin = await login(request, people.ADM.email, people.ADM.password);
  // As pessoas do roteiro já "viram" o tutorial (ADR 0030): ele abriria por cima de todas as telas. O tutorial.e2e.ts cria a sua.
  await call(request, 'POST', '/auth/me/tutorial', admin);

  const norte = await call<{ id: string }>(
    request,
    'POST',
    '/congregations',
    admin,
    {
      name: 'Congregação Norte',
      address: null,
      serviceTimes: [],
    },
  );
  const congregations = await call<{ id: string; isHeadquarters: boolean }[]>(
    request,
    'GET',
    '/congregations',
    admin,
  );
  const sede = congregations.find((c) => c.isHeadquarters)!.id;
  const roles = await call<{ id: string; name: string }[]>(
    request,
    'GET',
    '/roles',
    admin,
  );
  const roleId = (name: string) => roles.find((r) => r.name === name)!.id;

  /** Cria pela API (senha temporária) e troca a senha no primeiro acesso, como a pessoa faria. */
  async function person(
    key: Exclude<Person, 'ADM'>,
    role: string,
    congregationId: string | null,
    name: string,
  ) {
    const email = `${key.toLowerCase()}.${run}@e2e.test`;
    const created = await call<{ temporaryPassword: string }>(
      request,
      'POST',
      '/users',
      admin,
      { email, name, roleId: roleId(role), congregationId },
    );
    const finalPassword = password();
    const token = await login(request, email, created.temporaryPassword);
    await call(request, 'POST', '/auth/change-password', token, {
      currentPassword: created.temporaryPassword,
      newPassword: finalPassword,
    });
    await call(request, 'POST', '/auth/me/tutorial', token);
    people[key] = { email, password: finalPassword, name };
  }
  await person('TS', 'Tesoureiro', sede, 'Tânia Tesoureira');
  await person('TN', 'Tesoureiro', norte.id, 'Nilo Tesoureiro');
  await person('DIR', 'Diretoria', null, 'Diana Diretora');
  await person('DN', 'Dirigente', norte.id, 'Davi Dirigente');
  await person('SEC', 'Secretário', null, 'Sara Secretária');
  await person('EBD', 'Secretário da EBD', sede, 'Eva da EBD');
  await person('CAN', 'Cantina', sede, 'Clara da Cantina');

  const member = async (fullName: string, congregationId: string) =>
    (
      await call<{ id: string }>(request, 'POST', '/members', admin, {
        congregationId,
        fullName,
      })
    ).id;
  const members = {
    ana: await member('Ana Teste', sede),
    bruno: await member('Bruno Teste', norte.id),
  };

  mkdirSync(new URL('.', RUN_FILE), { recursive: true });
  writeFileSync(
    RUN_FILE,
    JSON.stringify({ churchName, people, members } satisfies RunData, null, 2),
  );
});
