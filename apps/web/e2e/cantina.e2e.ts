import { expect, test, type Page } from '@playwright/test';
import { brl, loginAs, readRun, type RunData, visit } from './support';

/*
 * Fatia 9: Cantina, cardápio e estoque (ADR 0027), NO CELULAR (375×812, o projeto `cantina` do playwright.config). A
 * Clara tem só o papel Cantina na Sede: entrar leva direto à Cantina, o menu tem só ela, e o resto do sistema responde
 * "sem acesso". Ela cadastra produto e insumo, registra compra, consumo e perda, e não consegue tirar mais do que tem.
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
test.beforeAll(() => {
  run = readRun();
});

const main = (page: Page) => page.getByRole('main');
const products = (page: Page) =>
  page.getByRole('list', { name: 'Produtos do cardápio' });
const supplies = (page: Page) => page.getByRole('list', { name: 'Insumos' });

test('C1 · Cantina no celular: só a Cantina, cardápio e estoque', async ({
  page,
}) => {
  await loginAs(page, run, 'CAN');

  await test.step('C1.1 entra direto na Cantina; o menu tem só ela', async () => {
    await expect(page).toHaveURL(/\/cantina$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Cantina' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Abrir o menu' }).click();
    await expect(
      page.getByRole('navigation', { name: 'Principal' }).getByRole('link'),
    ).toHaveText(['Cantina']);
    await page.keyboard.press('Escape');
    // Nada de rolagem para o lado no celular.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
  });

  await test.step('C1.2 fora da Cantina, sem acesso', async () => {
    for (const path of ['/membros', '/financeiro', '/congregacoes']) {
      await visit(page, path);
      await expect(main(page).getByRole('alert')).toBeVisible();
    }
    await visit(page, '/cantina');
  });

  await test.step('C1.3 cardápio: cadastra, recusa o repetido, edita e tira do caixa', async () => {
    await page.getByRole('link', { name: /Cardápio/ }).click();
    await page.getByRole('button', { name: 'Novo produto' }).click();
    await page.getByLabel('Nome').fill('Pastel');
    await page.getByLabel('Preço (R$)').fill('7,00');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(products(page)).toContainText('Pastel');
    await expect(products(page)).toContainText(brl('7,00'));

    // Repetido (sem caixa) é recusado pela API.
    await page.getByRole('button', { name: 'Novo produto' }).click();
    await page.getByLabel('Nome').fill('PASTEL');
    await page.getByLabel('Preço (R$)').fill('8,00');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(
      page.getByRole('form', { name: 'Novo produto' }).getByRole('alert'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();

    await products(page).getByRole('button', { name: 'Editar' }).click();
    const form = page.getByRole('form', { name: 'Editar Pastel' });
    await form.getByLabel('Preço (R$)').fill('7,50');
    await form.getByLabel(/À venda/).uncheck();
    await form.getByRole('button', { name: 'Salvar' }).click();
    await expect(products(page)).toContainText(brl('7,50'));
    await expect(products(page)).toContainText('Fora do cardápio');
  });

  await test.step('C1.4 estoque: insumo, compra, saída maior que o saldo recusada, alerta de mínimo', async () => {
    await page.getByRole('link', { name: 'Voltar para a Cantina' }).click();
    await page.getByRole('link', { name: /Estoque/ }).click();
    await page.getByRole('button', { name: 'Novo insumo' }).click();
    await page.getByLabel('Nome').fill('Óleo');
    await page.getByLabel('Unidade').selectOption('l');
    await page.getByLabel('Estoque mínimo (opcional)').fill('2');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    const oil = supplies(page)
      .getByRole('listitem')
      .filter({ hasText: 'Óleo' });
    await expect(oil).toContainText('0 litros');
    await expect(oil).toContainText('Abaixo do mínimo');

    await oil.getByRole('button', { name: 'Entrou' }).click();
    const entry = page.getByRole('dialog', { name: 'Entrou: Óleo' });
    await entry.getByLabel('Quantidade (litro)').fill('3');
    await entry.getByRole('button', { name: 'Registrar' }).click();
    await expect(oil).toContainText('3 litros');
    await expect(oil).not.toContainText('Abaixo do mínimo');

    await oil.getByRole('button', { name: 'Saiu' }).click();
    const out = page.getByRole('dialog', { name: 'Saiu: Óleo' });
    await out.getByLabel('Quantidade (litro)').fill('5');
    await out.getByRole('button', { name: 'Registrar' }).click();
    await expect(out.getByRole('alert')).toBeVisible();
    await out.getByLabel('Quantidade (litro)').fill('1,5');
    await out.getByRole('button', { name: 'Registrar' }).click();
    await expect(oil).toContainText('1,5 litros');
    await expect(oil).toContainText('Abaixo do mínimo');
  });

  await test.step('C1.5 perda exige o motivo; desfazer devolve o saldo', async () => {
    const oil = supplies(page)
      .getByRole('listitem')
      .filter({ hasText: 'Óleo' });
    await oil.getByRole('button', { name: 'Saiu' }).click();
    const out = page.getByRole('dialog', { name: 'Saiu: Óleo' });
    await out.getByLabel('Quantidade (litro)').fill('0,5');
    await out.getByLabel('Perda').check();
    await out.getByRole('button', { name: 'Registrar' }).click();
    await expect(out.getByRole('alert')).toContainText('motivo');
    await out.getByLabel('Motivo da perda').fill('Derramou');
    await out.getByRole('button', { name: 'Registrar' }).click();
    await expect(oil).toContainText('1 litro');
    await expect(main(page)).toContainText(
      'Perda de 0,5 litros de Óleo (Derramou)',
    );

    // O mais novo (a perda) vem primeiro na lista de movimentos.
    await page.getByRole('button', { name: 'Desfazer' }).first().click();
    await page
      .getByRole('dialog', { name: 'Desfazer o movimento?' })
      .getByRole('button', { name: 'Desfazer' })
      .click();
    await expect(oil).toContainText('1,5 litros');
  });
});
