import { expect, test, type Page } from '@playwright/test';
import { brl, loginAs, readRun, type RunData } from './support';

/*
 * Fatia 3: a tela inicial de cada papel. Roda DEPOIS de `financeiro.e2e.ts` (projeto dependente) e parte do que ele deixou:
 * Caixa Sede E2E com R$ 980,00, Caixa Norte E2E com R$ 330,00, nada pendente e dois membros ativos (Ana na Sede, Bruno na
 * Norte). Aqui o Tesoureiro da Norte cria um pedido e cada papel confere o que a tela inicial mostra dele.
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
test.beforeAll(() => {
  run = readRun();
});

const block = (page: Page, title: string) =>
  page.getByRole('region', { name: title, exact: true });
const blockTitles = (page: Page) =>
  page.getByRole('main').getByRole('heading', { level: 2 });

test('I1 · Tesoureiro da Norte: pede uma saída e a vê no início', async ({
  page,
}) => {
  await loginAs(page, run, 'TN');

  await test.step('I1.1 blocos do Tesoureiro', async () => {
    await page.goto('/');
    await expect(blockTitles(page)).toHaveText([
      'Financeiro do mês',
      'Seus pedidos aguardando a sede',
      'Todas as áreas',
    ]);
    const finance = block(page, 'Financeiro do mês');
    await expect(finance).toContainText(/Saldo\s*R\$\s?330,00/);
    await expect(
      finance.getByRole('list', { name: 'Saldo por conta' }),
    ).toContainText('Caixa Norte E2E');
    await expect(block(page, 'Seus pedidos aguardando a sede')).toContainText(
      'Nenhum pedido seu aguardando a sede.',
    );
  });

  await test.step('I1.2 "Nova entrada" leva ao formulário', async () => {
    await block(page, 'Financeiro do mês')
      .getByRole('link', { name: 'Nova entrada' })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Nova entrada' }),
    ).toBeVisible();
  });

  await test.step('I1.3 pede uma saída e ela aparece no início', async () => {
    await page.goto('/financeiro/lancamentos/saida');
    await page.getByLabel('Conta').selectOption({ label: 'Caixa Norte E2E' });
    await page
      .getByLabel('Categoria')
      .selectOption({ label: 'Material de consumo' });
    await page.getByLabel('Valor (R$)').fill('30,00');
    await page.getByLabel('Descrição (opcional)').fill('Lâmpadas do salão');
    await page.getByRole('button', { name: 'Enviar o pedido' }).click();
    await expect(page.getByText('Pedido de saída enviado.')).toBeVisible();
    await page.getByRole('link', { name: 'Início' }).click();
    const mine = block(page, 'Seus pedidos aguardando a sede');
    await expect(mine).toContainText('Lâmpadas do salão');
    await expect(mine).toContainText(brl('-30,00'));
  });
});

test('I2 · Diretoria: a fila primeiro, o consolidado e os membros', async ({
  page,
}) => {
  await loginAs(page, run, 'DIR');

  await test.step('I2.1 blocos na ordem: a fila vem primeiro', async () => {
    await expect(blockTitles(page)).toHaveText([
      'Aprovações da sede',
      'Financeiro do mês',
      'Membros',
      'Todas as áreas',
    ]);
  });

  await test.step('I2.2 a fila mostra o pedido da Norte', async () => {
    const queue = block(page, 'Aprovações da sede');
    await expect(queue).toContainText('1 pedido aguarda a decisão.');
    await expect(queue).toContainText('Lâmpadas do salão');
    await expect(queue).toContainText(brl('30,00'));
  });

  await test.step('I2.3 consolidado da igreja toda', async () => {
    const finance = block(page, 'Financeiro do mês');
    // O pedido pendente ainda não conta: 980 + 330.
    await expect(finance).toContainText(/Saldo\s*R\$\s?1\.310,00/);
    const byCongregation = finance.getByRole('list', {
      name: 'Saldo por congregação',
    });
    await expect(byCongregation).toContainText(/Sede\s*R\$\s?980,00/);
    await expect(byCongregation).toContainText(
      /Congregação Norte\s*R\$\s?330,00/,
    );
    // A Diretoria não lança.
    await expect(
      finance.getByRole('link', { name: 'Nova entrada' }),
    ).toHaveCount(0);
  });

  await test.step('I2.4 membros por situação', async () => {
    await expect(block(page, 'Membros')).toContainText(/Ativo\s*2/);
    await expect(
      block(page, 'Membros').getByRole('link', { name: 'Novo membro' }),
    ).toHaveCount(0);
  });

  await test.step('I2.5 a busca abre a lista já filtrada, sem o nome na URL', async () => {
    await page.getByLabel('Buscar membro pelo nome').fill('Ana');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page).toHaveURL(/\/membros$/);
    await expect(page.getByRole('main')).toContainText('Ana Teste');
    await expect(page.getByRole('main')).not.toContainText('Bruno Teste');
  });

  await test.step('I2.6 "Abrir a fila" leva à fila', async () => {
    await page.goto('/');
    await block(page, 'Aprovações da sede')
      .getByRole('link', { name: 'Abrir a fila' })
      .click();
    await expect(page).toHaveURL(/\/financeiro\/aprovacoes$/);
  });

  await test.step('I2.7 celular: blocos empilhados, sem rolagem lateral', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(blockTitles(page).first()).toHaveText('Aprovações da sede');
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits, 'a tela inicial rola para o lado no celular').toBe(true);
  });
});

test('I3 · Administrador: tudo, e só os pedidos dele em "seus pedidos"', async ({
  page,
}) => {
  await loginAs(page, run, 'ADM');
  await expect(blockTitles(page)).toHaveText([
    'Aprovações da sede',
    'Financeiro do mês',
    'Seus pedidos aguardando a sede',
    'Membros',
    'Administração',
    'Todas as áreas',
  ]);
  // O pedido pendente é do Tesoureiro da Norte, não do Administrador (que vê todos os lançamentos).
  await expect(block(page, 'Seus pedidos aguardando a sede')).toContainText(
    'Nenhum pedido seu aguardando a sede.',
  );
  const admin = block(page, 'Administração');
  await expect(admin.getByRole('link')).toHaveText([
    'Novo usuário',
    'Usuários',
    'Papéis',
    'Nova congregação',
  ]);
});

test('I4 · Dirigente da Norte e Secretário', async ({ page }) => {
  await test.step('I4.1 Dirigente: só a Norte, sem a fila', async () => {
    await loginAs(page, run, 'DN');
    await expect(blockTitles(page)).toHaveText([
      'Financeiro do mês',
      'Membros',
      'Todas as áreas',
    ]);
    await expect(block(page, 'Financeiro do mês')).toContainText(
      /Saldo\s*R\$\s?330,00/,
    );
    await expect(block(page, 'Membros')).toContainText(/Ativo\s*1/);
  });

  await test.step('I4.2 Secretário: membros, com "Novo membro"', async () => {
    await page.getByRole('button', { name: 'Sair' }).click();
    await loginAs(page, run, 'SEC');
    await expect(blockTitles(page)).toHaveText(['Membros', 'Todas as áreas']);
    await block(page, 'Membros')
      .getByRole('link', { name: 'Novo membro' })
      .click();
    await expect(page).toHaveURL(/\/membros\/novo$/);
  });
});
