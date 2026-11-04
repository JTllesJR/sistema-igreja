import { expect, test, type APIRequestContext } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  API_URL,
  dayFromToday,
  loginAs,
  logout,
  type RunData,
} from './support';
import {
  EXISTING_FILE,
  type DemoChurch,
  type DemoPerson,
} from './demo-roteiro';

/*
 * Só no modo demonstração (`pnpm demo`): nas igrejas que JÁ existem no banco do `pnpm dev`, cria um administrador de
 * demonstração (pela CLI do operador, como em produção), uma pessoa de cada papel e dados de todos os módulos pela API, e
 * entra como cada pessoa para ver as telas abrirem. Nada é apagado; nomes e e-mails levam a marca da execução. As igrejas
 * criadas pelos próprios testes ficam de fora. Os logins vão para `EXISTING_FILE` (ignorado pelo Git).
 */
const apiDir = fileURLToPath(new URL('../../api', import.meta.url));
const env = { ...process.env, DATABASE_URL: process.env['E2E_DATABASE_URL']! };
const run = Date.now().toString(36).slice(-5);
const password = () => randomBytes(18).toString('base64url');
const SKIP = /^Igreja (E2E|Demonstração) /;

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
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  token: string | null,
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

/** Login pela API; o limite é de 10 por minuto (ADR 0011): ao bater nele, espera e tenta de novo. */
async function login(request: APIRequestContext, email: string, pass: string) {
  for (let attempt = 1; ; attempt++) {
    const response = await request.post(`${API_URL}/auth/login`, {
      data: { email, password: pass },
    });
    if (response.status() !== 429 || attempt === 8) {
      expect(response.ok(), `login ${email}`).toBe(true);
      return ((await response.json()) as { accessToken: string }).accessToken;
    }
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
}

test.describe.configure({ mode: 'serial' });
// Cada igreja cria sete pessoas e entra como cada uma: bem mais que o tempo padrão de um teste.
test.setTimeout(1_800_000);

test('D · igrejas que já existem: uma pessoa de cada papel e dados de todos os módulos', async ({
  page,
  request,
}) => {
  const today = dayFromToday(0);
  const churches: DemoChurch[] = [];
  const existing = cli(['list-organizations'])
    .split('\n')
    .map((line) => line.split('\t'))
    .filter(([id, name]) => id && name && !SKIP.test(name));

  for (const [index, [organizationId, churchName]] of (
    existing as [string, string][]
  ).entries()) {
    // O e-mail é único no sistema inteiro: a marca leva a execução E a igreja.
    const tag = `${run}${index + 1}`;
    await test.step(churchName, async () => {
      const people: DemoPerson[] = [];
      const admin: DemoPerson = {
        role: 'Administrador',
        scope: 'igreja toda',
        name: 'Demo Administrador',
        email: `demo-adm.${tag}@demo.test`,
        password: password(),
      };
      cli(
        [
          'create-administrator',
          '--organization',
          organizationId,
          '--email',
          admin.email,
          '--name',
          admin.name,
          '--password-stdin',
        ],
        admin.password,
      );
      people.push(admin);
      const adm = await login(request, admin.email, admin.password);

      // Duas congregações, para o contexto de quem só vê uma: cria a segunda se a igreja tiver só a sede.
      let congregations = await call<
        { id: string; name: string; isHeadquarters: boolean; status: string }[]
      >(request, 'GET', '/congregations', adm);
      const active = congregations.filter((c) => c.status === 'ACTIVE');
      if (active.length < 2) {
        await call(request, 'POST', '/congregations', adm, {
          name: `Congregação Demo ${run}`,
          address: null,
          serviceTimes: [],
        });
        congregations = await call(request, 'GET', '/congregations', adm);
      }
      const sede = congregations.find((c) => c.isHeadquarters)!;
      const outra = congregations.find(
        (c) => !c.isHeadquarters && c.status === 'ACTIVE',
      )!;
      const roles = await call<{ id: string; name: string }[]>(
        request,
        'GET',
        '/roles',
        adm,
      );

      const person = async (
        key: string,
        role: string,
        where: { id: string; name: string } | null,
        name: string,
      ) => {
        const email = `demo-${key}.${tag}@demo.test`;
        const created = await call<{ temporaryPassword: string }>(
          request,
          'POST',
          '/users',
          adm,
          {
            email,
            name,
            roleId: roles.find((r) => r.name === role)!.id,
            congregationId: where?.id ?? null,
          },
        );
        const finalPassword = password();
        const first = await login(request, email, created.temporaryPassword);
        await call(request, 'POST', '/auth/change-password', first, {
          currentPassword: created.temporaryPassword,
          newPassword: finalPassword,
        });
        const p: DemoPerson = {
          role,
          scope: where?.name ?? 'igreja toda',
          name,
          email,
          password: finalPassword,
        };
        people.push(p);
        return p;
      };
      const ts = await person('ts', 'Tesoureiro', sede, 'Demo Tesoureira Sede');
      await person('tn', 'Tesoureiro', outra, 'Demo Tesoureiro Outra');
      await person('dn', 'Dirigente', outra, 'Demo Dirigente Outra');
      await person('sec', 'Secretário', null, 'Demo Secretária');
      await person('dir', 'Diretoria', null, 'Demo Diretora');
      await person('ebd', 'Secretário da EBD', sede, 'Demo Secretário EBD');
      await person('cantina', 'Cantina', sede, 'Demo Cantina');

      await test.step('membros', async () => {
        for (const [fullName, where] of [
          [`Demo Membro Ana ${run}`, sede],
          [`Demo Membro Bruno ${run}`, sede],
          [`Demo Membro Carla ${run}`, outra],
        ] as const) {
          await call(request, 'POST', '/members', adm, {
            congregationId: where.id,
            fullName,
          });
        }
      });
      const members = await call<{ items: { id: string; fullName: string }[] }>(
        request,
        'GET',
        `/members?search=${encodeURIComponent(`Demo Membro Ana ${run}`)}`,
        adm,
      );
      const ana = members.items[0]!;

      await test.step('financeiro: conta, entrada e um pedido de saída para a Diretoria', async () => {
        await call(request, 'POST', '/finance/categories/defaults', adm, {});
        const categories = await call<
          { id: string; direction: string; status: string }[]
        >(request, 'GET', '/finance/categories', adm);
        const account = await call<{ id: string }>(
          request,
          'POST',
          '/finance/accounts',
          adm,
          { congregationId: sede.id, name: `Caixa Demo ${run}`, kind: 'CASH' },
        );
        const tsToken = await login(request, ts.email, ts.password);
        const category = (direction: string) =>
          categories.find(
            (c) => c.direction === direction && c.status === 'ACTIVE',
          )!.id;
        await call(request, 'POST', '/finance/entries/income', tsToken, {
          accountId: account.id,
          categoryId: category('IN'),
          amountCents: 25_000,
          occurredOn: today,
          description: 'Oferta do culto (demonstração)',
        });
        await call(request, 'POST', '/finance/entries/expenses', tsToken, {
          accountId: account.id,
          categoryId: category('OUT'),
          amountCents: 4_500,
          occurredOn: today,
          description: 'Material de limpeza (aguarda a Diretoria)',
        });
      });

      await test.step('agenda: culto toda semana na sede', async () => {
        await call(request, 'POST', '/calendar/events', adm, {
          congregationId: sede.id,
          title: `Culto de demonstração ${run}`,
          description: null,
          location: 'Templo',
          responsible: 'Pr. Demonstração',
          department: 'Louvor',
          category: 'WORSHIP',
          isPublic: true,
          status: 'CONFIRMED',
          start: `${today}T19:00`,
          end: `${today}T21:00`,
          recurrence: { frequency: 'WEEKLY', until: null },
        });
      });

      await test.step('EBD: classe, alunos, domingo fechado, caixa e revistas', async () => {
        const turma = await call<{ id: string }>(
          request,
          'POST',
          '/sunday-school/classes',
          adm,
          { congregationId: sede.id, name: `Demo Adultos ${run}` },
        );
        const student = await call<{ id: string }>(
          request,
          'POST',
          '/sunday-school/students',
          adm,
          {
            congregationId: sede.id,
            classId: turma.id,
            from: today,
            memberId: ana.id,
            name: null,
            phone: null,
          },
        );
        await call(request, 'POST', '/sunday-school/students', adm, {
          congregationId: sede.id,
          classId: turma.id,
          from: today,
          memberId: null,
          name: `Demo Visitante ${run}`,
          phone: '(81) 99999-0000',
        });
        await call(request, 'POST', '/sunday-school/terms', adm, {
          congregationId: sede.id,
          role: 'TEACHER',
          memberId: ana.id,
          classId: turma.id,
          from: today,
          until: null,
        });
        // A igreja pode já ter fechado o domingo de hoje (outra demonstração, ou à mão): aí ele fica como está.
        const lesson = await call<{ status: string }>(
          request,
          'GET',
          `/sunday-school/lessons/${today}?congregationId=${sede.id}`,
          adm,
        );
        if (lesson.status === 'OPEN') {
          await call(
            request,
            'PUT',
            `/sunday-school/lessons/${today}/classes/${turma.id}`,
            adm,
            {
              presentStudentIds: [student.id],
              visitors: 2,
              offeringCents: 1500,
            },
          );
          await call(
            request,
            'POST',
            `/sunday-school/lessons/${today}/close`,
            adm,
            { congregationId: sede.id },
          );
        }
        await call(request, 'POST', '/sunday-school/magazines', adm, {
          congregationId: sede.id,
          quarter: `${today.slice(0, 4)}-T${Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1}`,
          title: `Lições Bíblicas Demo ${run}`,
          kind: 'RECEIVED',
          classId: null,
          quantity: 10,
          date: today,
        });
      });

      await test.step('cada pessoa entra e vê o início e as telas dela', async () => {
        for (const p of people) {
          await loginAs(
            page,
            { people: { ADM: p } } as unknown as RunData,
            'ADM',
          );
          await expect(
            page.getByRole('heading', { level: 1 }).first(),
          ).toBeVisible();
          await logout(page);
        }
      });

      churches.push({ churchName, people });
    });
  }

  mkdirSync(new URL('.', EXISTING_FILE), { recursive: true });
  writeFileSync(EXISTING_FILE, JSON.stringify(churches, null, 2));
});
