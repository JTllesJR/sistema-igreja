import { expect, test, type Page } from '@playwright/test';
import { loginAs, readRun, type RunData, visit } from './support';

/*
 * Usuário ligado ao membro (ADR 0026). Roda depois de `ebd.e2e.ts` e parte da Ana Teste (membro da Sede, da semente; o
 * Bruno foi anonimizado na fatia de membros), que ainda não entra no sistema. O Administrador dá acesso a ela pela ficha, confere a ligação na lista de usuários,
 * desliga e liga de novo.
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
test.beforeAll(() => {
  run = readRun();
});

const main = (page: Page) => page.getByRole('main');
const card = (page: Page, name: string) =>
  page.getByRole('listitem').filter({
    has: page.getByRole('heading', { level: 2, name }),
  });

test('U1 · Administrador: dá acesso a um membro pela ficha, desliga e liga de novo', async ({
  page,
}) => {
  const email = `ana.${Date.now().toString(36)}@e2e.test`;
  await loginAs(page, run, 'ADM');

  await test.step('U1.1 pela ficha do membro, o cadastro já vem ligado', async () => {
    await visit(page, '/membros');
    await page.getByRole('link', { name: /^Ana Teste/ }).click();
    await page.getByRole('link', { name: 'Dar acesso ao sistema' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Novo usuário' }),
    ).toBeVisible();
    await expect(main(page)).toContainText('Ficha de membro');
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue(
      'Ana Teste',
    );
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Papel').selectOption({ label: 'Secretário' });
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(main(page)).toContainText(email);
  });

  await test.step('U1.2 a ficha mostra que ele já tem acesso', async () => {
    await visit(page, '/membros');
    await page.getByRole('link', { name: /^Ana Teste/ }).click();
    await expect(
      page.getByRole('link', { name: 'Tem acesso ao sistema' }),
    ).toBeVisible();
  });

  await test.step('U1.3 na lista de usuários: desliga e liga de novo', async () => {
    await visit(page, '/usuarios');
    const ana = card(page, 'Ana Teste');
    await expect(ana.getByRole('link', { name: 'ver a ficha' })).toBeVisible();

    await ana.getByRole('button', { name: 'Desligar da ficha' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Desligar' })
      .click();
    await expect(ana).toContainText('Sem ficha de membro ligada.');

    await ana.getByRole('button', { name: 'Ligar a um membro' }).click();
    await ana.getByLabel('Ficha de membro (opcional)').fill('Ana');
    await ana
      .getByRole('list', { name: 'Membros encontrados' })
      .getByRole('button', { name: 'Ana Teste' })
      .click();
    await expect(ana.getByRole('link', { name: 'ver a ficha' })).toBeVisible();
  });
});
