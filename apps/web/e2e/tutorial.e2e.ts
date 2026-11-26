import { expect, test, type APIRequestContext } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { API_URL, readRun, visit } from './support';

/*
 * Tutorial de primeiro acesso (ADR 0030), no celular. O Administrador cria pela API uma pessoa da Cantina; ela entra com a
 * senha temporária, troca a senha e o tutorial abre sozinho. Ela avança, pula, recarrega (o servidor lembrou: não abre de
 * novo) e revê o tutorial em "Minha conta", indo até "Concluir".
 */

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
  return (await response.json()) as T;
}

test('T1 · primeiro acesso da Cantina: o tutorial abre, pula e se revê em Minha conta', async ({
  page,
  request,
}) => {
  const run = readRun();
  const email = `tut.${Date.now().toString(36)}@e2e.test`;
  let temporary = '';

  await test.step('T1.1 o Administrador cria a pessoa da Cantina', async () => {
    const admin = (
      await call<{ accessToken: string }>(
        request,
        'POST',
        '/auth/login',
        undefined,
        { email: run.people.ADM.email, password: run.people.ADM.password },
      )
    ).accessToken;
    const roles = await call<{ id: string; name: string }[]>(
      request,
      'GET',
      '/roles',
      admin,
    );
    const congregations = await call<{ id: string; isHeadquarters: boolean }[]>(
      request,
      'GET',
      '/congregations',
      admin,
    );
    temporary = (
      await call<{ temporaryPassword: string }>(
        request,
        'POST',
        '/users',
        admin,
        {
          email,
          name: 'Tereza da Cantina',
          roleId: roles.find((r) => r.name === 'Cantina')!.id,
          congregationId: congregations.find((c) => c.isHeadquarters)!.id,
        },
      )
    ).temporaryPassword;
  });

  const tutorial = page.getByRole('dialog');

  await test.step('T1.2 entra, troca a senha e o tutorial abre sozinho', async () => {
    await visit(page, '/entrar');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Senha', { exact: true }).fill(temporary);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/trocar-senha/);
    // Até trocar a senha, nada de tutorial: a troca vem primeiro.
    await expect(tutorial).toHaveCount(0);
    // Senha só desta execução, gerada aqui e descartada no fim (banco de teste).
    const final = `${randomBytes(12).toString('base64url')}#Aa1`;
    await page.getByLabel('Nova senha', { exact: true }).fill(final);
    await page.getByLabel('Repita a nova senha').fill(final);
    await page.getByRole('button', { name: 'Trocar a senha' }).click();

    await expect(tutorial).toBeVisible();
    await expect(tutorial).toContainText(/Passo 1 de \d+/);
    // O foco está no título do cartão: o leitor de tela começa por ele.
    await expect(tutorial.getByRole('heading')).toBeFocused();
    await expect(tutorial.getByRole('button', { name: 'Voltar' })).toHaveCount(
      0,
    );
  });

  await test.step('T1.3 avança, volta e pula', async () => {
    await tutorial.getByRole('button', { name: 'Próximo' }).click();
    await expect(tutorial).toContainText(/Passo 2 de \d+/);
    await expect(tutorial).toContainText('Abrir o caixa');
    await tutorial.getByRole('button', { name: 'Voltar' }).click();
    await expect(tutorial).toContainText(/Passo 1 de \d+/);
    await tutorial.getByRole('button', { name: 'Pular tutorial' }).click();
    await expect(tutorial).toHaveCount(0);
  });

  await test.step('T1.4 recarregar não abre de novo (o servidor guardou)', async () => {
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Mais', exact: true }),
    ).toBeVisible();
    await expect(tutorial).toHaveCount(0);
  });

  await test.step('T1.5 revê em Minha conta e vai até Concluir', async () => {
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
    await page.getByRole('link', { name: 'Minha conta' }).click();
    const button = page.getByRole('button', { name: 'Ver o tutorial' });
    await button.click();
    await expect(tutorial).toContainText(/Passo 1 de \d+/);
    const total = Number(
      // `textContent`, não `innerText`: o "Passo X de N" aparece em maiúsculas pelo CSS.
      /Passo 1 de (\d+)/.exec((await tutorial.textContent()) ?? '')![1],
    );
    for (let i = 1; i < total; i++) {
      await tutorial.getByRole('button', { name: 'Próximo' }).click();
    }
    await expect(tutorial).toContainText(`Passo ${total} de ${total}`);
    await expect(tutorial).toContainText('Fechar o caixa');
    // No último passo não há "Pular": só concluir.
    await expect(
      tutorial.getByRole('button', { name: 'Pular tutorial' }),
    ).toHaveCount(0);
    await tutorial.getByRole('button', { name: 'Concluir' }).click();
    await expect(tutorial).toHaveCount(0);
    await expect(button).toBeFocused();
  });
});
