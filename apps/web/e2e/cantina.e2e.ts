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
// PNG de 1 pixel (o mesmo do e2e da foto de perfil).
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);
// No celular, o painel da Cantina se abre pelo atalho da barra de baixo (o "voltar" só aparece no computador, ADR 0032).
const toCanteen = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Atalhos' })
    .getByRole('link', { name: 'Cantina', exact: true })
    .click();
// Os atalhos da tela inicial da Cantina (embaixo dos cartões de vendas e pedidos).
const parts = (page: Page) =>
  page.getByRole('navigation', { name: 'Partes da Cantina' });
// Vender e Caixa são telas separadas (ADR 0033): o botão do centro leva ao Vender; o Caixa fica no menu "Mais".
const toSell = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Atalhos' })
    .getByRole('link', { name: 'Vender' })
    .click();
// A venda rápida (ADR 0033): "Escolher cliente" e o atalho "Sem nome, receber agora" abrem a folha de cobrar.
async function quickSale(page: Page) {
  await bar(page).getByRole('button', { name: 'Escolher cliente' }).click();
  await page.getByRole('button', { name: 'Sem nome, receber agora' }).click();
}
async function toRegister(page: Page) {
  await page.getByRole('button', { name: 'Mais', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Caixa', exact: true })
    .click();
}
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
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
    await expect(
      page.getByRole('navigation', { name: 'Principal' }).getByRole('link'),
    ).toHaveText([
      'Cantina',
      'Vender',
      'Pedidos',
      'Caixa',
      'Fiado',
      'Clientes',
      'Cardápio',
      'Estoque',
      'Fechamentos',
      'Relatórios',
    ]);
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
    await main(page)
      .getByRole('link', { name: /Cardápio/ })
      .click();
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
    await toCanteen(page);
    await main(page)
      .getByRole('link', { name: /Estoque/ })
      .click();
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

/*
 * Fatia 2 (ADR 0027, item 9): o caixa rápido e o fiado, ainda no celular. A Clara abre o caixa com troco, vende à vista
 * com troco calculado, vende fiado para a Ana Teste, cancela uma venda com motivo, define o limite do fiado, recebe
 * parte da dívida e vê o fiado novo ser recusado por passar do limite.
 */
const grid = (page: Page) =>
  page.getByRole('list', { name: 'Produtos à venda' });
const bar = (page: Page) => page.getByRole('region', { name: 'Carrinho' });
const sales = (page: Page) =>
  page.getByRole('list', { name: 'Vendas de hoje' });

test('C2 · Cantina no celular: caixa rápido, troco, fiado, cancelamento e limite', async ({
  page,
}) => {
  await loginAs(page, run, 'CAN');

  await test.step('C2.1 cardápio do dia: coxinha e suco', async () => {
    await main(page)
      .getByRole('link', { name: /Cardápio/ })
      .click();
    for (const [name, price] of [
      ['Coxinha', '6,00'],
      ['Suco', '4,50'],
    ] as const) {
      await page.getByRole('button', { name: 'Novo produto' }).click();
      await page.getByLabel('Nome').fill(name);
      await page.getByLabel('Preço (R$)').fill(price);
      await page.getByRole('button', { name: 'Salvar' }).click();
      await expect(products(page)).toContainText(name);
    }
    await toCanteen(page);
  });

  await test.step('C2.1b categoria e foto: o Suco vai para "Bebidas", com foto (ADR 0033)', async () => {
    await main(page)
      .getByRole('link', { name: /Cardápio/ })
      .click();
    await page.getByRole('tab', { name: 'Categorias' }).click();
    await page.getByLabel('Nova categoria').fill('Bebidas');
    await page.getByRole('button', { name: 'Criar' }).click();
    await expect(
      page.getByRole('list', { name: 'Categorias do cardápio' }),
    ).toContainText('Bebidas');

    await page.getByRole('tab', { name: 'Produtos' }).click();
    await page.getByRole('button', { name: 'Editar Suco' }).click();
    await page
      .getByRole('region', { name: 'Foto de Suco' })
      .locator('input[type="file"]')
      .setInputFiles({
        name: 'suco.png',
        mimeType: 'image/png',
        buffer: PIXEL,
      });
    const modal = page.getByRole('dialog', { name: 'Ajustar a foto' });
    await modal.getByRole('button', { name: 'Salvar a foto' }).click();
    await expect(modal).toHaveCount(0);
    await page.getByLabel('Categoria').selectOption({ label: 'Bebidas' });
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(products(page)).toContainText('Bebidas');
    await expect(products(page).getByTestId('produto-foto')).toHaveCount(1);

    // Categoria com produto não se apaga: a tela diz quantos usam.
    await page.getByRole('tab', { name: 'Categorias' }).click();
    await page.getByRole('button', { name: 'Apagar Bebidas' }).click();
    await expect(main(page)).toContainText('1 produto usa esta categoria');
    await toCanteen(page);
  });

  await test.step('C2.1c clientes da Cantina: cadastra, acha e edita (ADR 0033)', async () => {
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Clientes', exact: true })
      .click();
    await page.getByRole('button', { name: 'Novo cliente' }).click();
    const sheet = page.getByRole('dialog', { name: 'Novo cliente' });
    await sheet.getByLabel('Nome').fill('Lia Visitante');
    await sheet.getByLabel('Telefone (opcional)').fill('(27) 99999-1234');
    await sheet.getByRole('button', { name: 'Salvar' }).click();
    const customers = page.getByRole('list', { name: 'Clientes da Cantina' });
    await expect(customers).toContainText('(27) 99999-1234');

    await page.getByLabel('Buscar cliente').fill('lia');
    await customers.getByRole('button', { name: /Lia Visitante/ }).click();
    const edit = page.getByRole('dialog', { name: 'Editar cliente' });
    await edit.getByLabel('Telefone (opcional)').fill('27 3333 4444');
    await edit.getByRole('button', { name: 'Salvar' }).click();
    await expect(customers).toContainText('(27) 3333-4444');
    await toCanteen(page);
  });

  await test.step('C2.2 abre o caixa com R$ 50 de troco', async () => {
    // A tela inicial avisa que o caixa não foi aberto (ADR 0033); os atalhos ficam embaixo.
    await expect(
      main(page).getByRole('link', { name: /Vendido hoje/ }),
    ).toContainText('Abrir o caixa');
    await parts(page)
      .getByRole('link', { name: /^Caixa/ })
      .click();
    await page.getByLabel('Troco na gaveta (R$)').fill('50,00');
    await page.getByRole('button', { name: 'Abrir o caixa' }).click();
    await expect(main(page)).toContainText('Caixa aberto');
    // O Caixa não mostra produto nenhum: vender é na tela do Vender (ADR 0033).
    await expect(grid(page)).toHaveCount(0);
    await toSell(page);
    // O produto fora do cardápio (o Pastel da C1) não aparece no Vender.
    await expect(grid(page)).not.toContainText('Pastel');
  });

  await test.step('C2.3 vende à vista: o total no rodapé e o troco na hora', async () => {
    await grid(page)
      .getByRole('button', { name: /^Coxinha/ })
      .click();
    await grid(page)
      .getByRole('button', { name: /^Coxinha/ })
      .click();
    await grid(page).getByRole('button', { name: /^Suco/ }).click();
    // Três toques seguidos, com a animação do anterior ainda rodando: cada um conta (ADR 0032, a ação vem antes).
    await expect(bar(page)).toContainText('3 itens');
    await expect(bar(page)).toContainText(brl('16,50'));
    // A barra fixa não pede rolagem para o lado, nem no celular de 320 px.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
    await page.setViewportSize({ width: 320, height: 640 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    await page.setViewportSize({ width: 375, height: 812 });

    // A aba "Bebidas" mostra só o Suco, com a foto; "Todos" volta a grade inteira.
    await page.getByRole('tab', { name: 'Bebidas' }).click();
    await expect(grid(page).getByRole('listitem')).toHaveCount(1);
    await expect(grid(page).getByTestId('produto-foto')).toHaveCount(1);
    await page.getByRole('tab', { name: 'Todos' }).click();
    await expect(grid(page).getByRole('listitem')).toHaveCount(2);

    // A busca em pílula filtra a grade; sem resultado, diz o que procurou.
    await page.getByLabel('Buscar produto').fill('xyz');
    await expect(main(page)).toContainText('Nenhum produto com “xyz”.');
    await page.getByLabel('Buscar produto').fill('cox');
    await expect(grid(page)).not.toContainText('Suco');
    await page.getByLabel('Buscar produto').fill('');

    await quickSale(page);
    const pay = page.getByRole('dialog', { name: /Cobrar/ });
    await pay.getByLabel('Valor recebido (R$)').fill('20,00');
    await expect(pay).toContainText(brl('3,50'));
    await pay.getByRole('button', { name: 'Confirmar venda' }).click();
    await expect(main(page)).toContainText('Troco: R$');
    await expect(bar(page)).toHaveCount(0);
    await toRegister(page);
    await expect(
      page.getByRole('region', { name: 'Resumo do caixa' }),
    ).toContainText(brl('66,50'));
  });

  await test.step('C2.4 vende fiado para a Ana Teste, com "reduzir movimento" ligado', async () => {
    // Quem pediu ao celular menos movimento vende do mesmo jeito (ADR 0032, item 4).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await toSell(page);
    await grid(page)
      .getByRole('button', { name: /^Coxinha/ })
      .click();
    await quickSale(page);
    const pay = page.getByRole('dialog', { name: /Cobrar/ });
    await pay.getByLabel('Fiado').check();
    await pay.getByLabel('Membro do fiado').fill('Ana');
    await pay
      .getByRole('list', { name: 'Membros encontrados' })
      .getByRole('button', { name: 'Ana Teste' })
      .click();
    await expect(pay).toContainText('Não deve nada na Cantina.');
    await pay.getByRole('button', { name: 'Confirmar venda' }).click();
    await expect(main(page)).toContainText('(Fiado)');
    await toRegister(page);
    await expect(sales(page)).toContainText('Ana Teste');
    await page.emulateMedia({ reducedMotion: null });
  });

  await test.step('C2.5 cancela a venda à vista, com motivo', async () => {
    await sales(page)
      .getByRole('listitem')
      .filter({ hasText: 'Dinheiro' })
      .getByRole('button', { name: 'Cancelar' })
      .click();
    const dialog = page.getByRole('dialog', { name: /Cancelar a venda/ });
    await dialog.getByLabel('Motivo').fill('lançada errado');
    await dialog.getByRole('button', { name: 'Cancelar venda' }).click();
    await expect(
      sales(page).getByRole('listitem').filter({ hasText: 'Dinheiro' }),
    ).toContainText('Cancelada');
    await expect(
      page.getByRole('region', { name: 'Resumo do caixa' }),
    ).toContainText(brl('50,00'));
  });

  await test.step('C2.6 fiado: limite de R$ 5, recebe R$ 2 da Ana por PIX', async () => {
    await toCanteen(page);
    await parts(page)
      .getByRole('link', { name: /^Fiado/ })
      .click();
    await expect(main(page)).toContainText('Sem limite');
    await page.getByRole('button', { name: 'Alterar' }).click();
    await page.getByLabel('Novo limite (R$)').fill('5,00');
    await page.getByRole('button', { name: 'Salvar limite' }).click();
    await expect(main(page)).toContainText('Limite do fiado: R$');

    const debtors = page.getByRole('list', { name: 'Quem deve' });
    await expect(debtors).toContainText('Ana Teste');
    await expect(debtors).toContainText(brl('6,00'));
    await expect(debtors).toContainText('Deve R$');
    // A lista de quem deve cabe no celular de 320 px.
    await page.setViewportSize({ width: 320, height: 640 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    await page.setViewportSize({ width: 375, height: 812 });
    await debtors.getByRole('button', { name: /Ana Teste/ }).click();
    await page.getByRole('button', { name: 'Receber' }).click();
    const receive = page.getByRole('dialog', { name: 'Receber de Ana Teste' });
    await receive.getByLabel('Valor recebido (R$)').fill('2,00');
    await receive.getByLabel('PIX').check();
    await receive
      .getByRole('button', { name: 'Registrar recebimento' })
      .click();
    await expect(main(page)).toContainText('Recebido R$');
    await expect(debtors).toContainText(brl('4,00'));
  });

  await test.step('C2.7 o fiado que passaria do limite é recusado, com o motivo', async () => {
    await toSell(page);
    await grid(page)
      .getByRole('button', { name: /^Coxinha/ })
      .click();
    await quickSale(page);
    const pay = page.getByRole('dialog', { name: /Cobrar/ });
    await pay.getByLabel('Fiado').check();
    await pay.getByLabel('Membro do fiado').fill('Ana');
    await pay
      .getByRole('list', { name: 'Membros encontrados' })
      .getByRole('button', { name: 'Ana Teste' })
      .click();
    await pay.getByRole('button', { name: 'Confirmar venda' }).click();
    await expect(pay.getByRole('alert')).toContainText('limite de R$ 5,00');
    await pay.getByRole('button', { name: 'Voltar' }).click();
    // O carrinho continua: dá para cobrar de outro jeito.
    await expect(bar(page)).toContainText('1 item');
  });

  await test.step('C2.8 pedido para a Lia (cliente): a bolinha, Pedidos, mais um item e Receber; sem fiado (ADR 0033)', async () => {
    // O carrinho da C2.7 (uma coxinha) vira o pedido da Lia Visitante, cliente cadastrada na C2.1c.
    await bar(page).getByRole('button', { name: 'Escolher cliente' }).click();
    const picker = page.getByRole('dialog', { name: 'Quem está comprando?' });
    await picker.getByLabel('Nome de quem compra').fill('Lia');
    await picker
      .getByRole('list', { name: 'Encontrados' })
      .getByRole('button', { name: /Lia Visitante/ })
      .click();
    await expect(main(page)).toContainText('Pedido Nº 1 de Lia Visitante');
    await expect(bar(page)).toHaveCount(0);
    // A tela inicial mostra o vendido hoje e o pedido aberto, sem nomes.
    await toCanteen(page);
    await expect(
      main(page).getByRole('link', { name: /Vendido hoje/ }),
    ).toContainText(/venda/);
    await expect(
      main(page).getByRole('link', { name: /Pedidos abertos/ }),
    ).toContainText('1 aberto');

    const shortcuts = page.getByRole('navigation', { name: 'Atalhos' });
    await expect(
      shortcuts.getByRole('link', { name: /1 aberto/ }),
    ).toBeVisible();
    await shortcuts.getByRole('link', { name: /Pedidos/ }).click();
    const orders = page.getByRole('list', { name: 'Pedidos' });
    await orders.getByRole('button', { name: /Nº 1 · Lia Visitante/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Pedido Nº 1' });
    await sheet.getByRole('button', { name: 'Mais um Coxinha' }).click();
    await expect(sheet).toContainText(brl('12,00'));
    await sheet.getByRole('button', { name: /^Receber/ }).click();
    const pay = page.getByRole('dialog', { name: /Receber/ });
    // Lia não é membro: o fiado fica desativado, com o motivo escrito.
    await expect(pay.getByLabel('Fiado')).toBeDisabled();
    await expect(pay).toContainText('Fiado só para membro.');
    await pay.getByRole('button', { name: 'Confirmar recebimento' }).click();
    await expect(main(page)).toContainText('Pedido Nº 1 recebido');
    await page.getByRole('tab', { name: 'Recebidos hoje' }).click();
    await expect(orders).toContainText('Lia Visitante');
  });
});

/*
 * Fatia 3 (ADR 0027, item 10): reforço (estornado), sangria e despesa; o fechamento com a gaveta contada; os fechamentos e o
 * relatório; e a Tesoureira, que vê o caixa da Cantina sem ver quem deve.
 */
const movements = (page: Page) =>
  page.getByRole('list', { name: 'Movimentos do caixa' });

async function entry(page: Page, kind: string, amount: string, reason: string) {
  await page
    .getByRole('region', { name: 'Movimentos do caixa' })
    .getByRole('button', { name: kind, exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: kind });
  await dialog.getByLabel('Valor (R$)').fill(amount);
  if (kind === 'Despesa') {
    await dialog.getByLabel('PIX').check();
    await dialog.getByLabel('O que foi comprado').fill(reason);
  } else {
    await dialog.getByLabel('Motivo').fill(reason);
  }
  await dialog.getByRole('button', { name: /^Registrar/ }).click();
  await expect(main(page)).toContainText(`${kind} de R$`);
}

test('C3 · Cantina no celular: movimentos, fechamento, relatório e a Tesoureira', async ({
  page,
}) => {
  await loginAs(page, run, 'CAN');

  await test.step('C3.1 reforço, sangria e despesa; o reforço é estornado', async () => {
    await page.getByRole('link', { name: /^Caixa/ }).click();
    // Se a C2 rodou antes da meia-noite e esta depois, o caixa de hoje ainda não existe.
    const openForm = page.getByLabel('Troco na gaveta (R$)');
    if (await openForm.isVisible()) {
      await openForm.fill('50');
      await page.getByRole('button', { name: 'Abrir o caixa' }).click();
    }
    await entry(page, 'Reforço', '20,00', 'troco da tesouraria');
    await entry(page, 'Sangria', '30,00', 'levado à tesouraria');
    await entry(page, 'Despesa', '8,00', 'gelo');
    await movements(page)
      .getByRole('listitem')
      .filter({ hasText: 'Reforço' })
      .first()
      .getByRole('button', { name: 'Estornar' })
      .click();
    const dialog = page.getByRole('dialog', { name: /Estornar/ });
    await dialog.getByLabel('Motivo').fill('não veio troco');
    await dialog.getByRole('button', { name: 'Estornar' }).click();
    await expect(movements(page)).toContainText('Estornado');
    await expect(movements(page)).toContainText('Estorno: não veio troco');
    // Gaveta: R$ 50,00 + 20 − 20 (estorno) − 30 = R$ 20,00, mais os R$ 12,00 do pedido da Lia (C2.8) = R$ 32,00;
    // a despesa foi por PIX.
    await expect(
      page.getByRole('region', { name: 'Resumo do caixa' }),
    ).toContainText(brl('32,00'));
  });

  await test.step('C3.2 fecha contando R$ 31: falta de R$ 1; o caixa para de vender', async () => {
    await page.getByRole('button', { name: 'Fechar o caixa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Fechar o caixa' });
    await expect(dialog).toContainText(brl('32,00'));
    await dialog.getByLabel('Dinheiro contado (R$)').fill('31,00');
    await expect(dialog).toContainText(/Falta de R\$\s?1,00/);
    await dialog.getByLabel('Observação (opcional)').fill('faltou uma moeda');
    await dialog.getByRole('button', { name: 'Fechar o caixa' }).click();
    await expect(
      page.getByRole('region', { name: /Caixa fechado/ }),
    ).toContainText(/Falta de R\$\s?1,00/);
    await expect(
      page.getByRole('list', { name: 'Produtos à venda' }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Fechar o caixa' }),
    ).toHaveCount(0);
  });

  await test.step('C3.3 os fechamentos e o relatório de vendas', async () => {
    await toCanteen(page);
    await page.getByRole('link', { name: /Fechamentos/ }).click();
    const days = page.getByRole('list', { name: 'Caixas do período' });
    await expect(days).toContainText(/Falta de R\$\s?1,00/);
    await expect(days).toContainText('faltou uma moeda');

    await toCanteen(page);
    await main(page)
      .getByRole('link', { name: /Relatórios/ })
      .click();
    await expect(
      page.getByRole('region', { name: 'Vendas por produto' }),
    ).toContainText('Coxinha');
    // Os gráficos (desenho de 2026-11-26): a frase do dia mais forte fica escrita, não só na cor.
    await expect(
      page.getByRole('region', { name: 'Vendas por dia' }),
    ).toContainText('Dia mais forte');
    await expect(
      page.getByRole('region', { name: 'Quem deve (fiado)' }),
    ).toContainText('Ana Teste');
    await expect(page.getByRole('button', { name: 'Imprimir' })).toBeVisible();
  });

  await test.step('C3.4 a Tesoureira vê o Caixa da Cantina, mas não quem deve', async () => {
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
    await page.getByRole('button', { name: 'Sair' }).click();
    await loginAs(page, run, 'TS');
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Principal' });
    await expect(
      nav.getByRole('link', { name: 'Caixa da Cantina' }),
    ).toBeVisible();
    await expect(
      nav.getByRole('link', { name: 'Cantina', exact: true }),
    ).toHaveCount(0);
    await nav.getByRole('link', { name: 'Caixa da Cantina' }).click();
    const days = page.getByRole('list', { name: 'Caixas do período' });
    await expect(days).toContainText(/Falta de R\$\s?1,00/);
    await expect(main(page)).not.toContainText('Ana Teste');
    await visit(page, '/cantina/fiado');
    await expect(main(page).getByRole('alert')).toBeVisible();
  });
});
