import { expect, test, type Page } from '@playwright/test';
import {
  brl,
  dayFromToday,
  loginAs,
  logout,
  menu,
  readRun,
  type RunData,
  visit,
} from './support';

/*
 * O roteiro docs/roteiro-teste-navegador-financeiro.md, automatizado (ADR 0022). Cada `test` é um bloco (um papel) e cada
 * `test.step` é um caso, com o mesmo código do roteiro. Em série: o Tesoureiro pede, a Diretoria decide, e assim por diante.
 * Numa igreja nova a cada execução, os valores esperados são exatos.
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
test.beforeAll(() => {
  run = readRun();
});

const row = (page: Page, text: string | RegExp) =>
  page.getByRole('row').filter({ hasText: text });
const card = (page: Page, text: string | RegExp) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: text });
const accountItem = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Contas', exact: true })
    .getByRole('listitem')
    .filter({ hasText: name });
const dialog = (page: Page) => page.getByRole('dialog');

/** Abre uma rota sem permissão: a casca fica de pé e o aviso da API aparece. */
async function expectDenied(page: Page, path: string) {
  await visit(page, path);
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await expect(menu(page).first()).toBeVisible();
}

/** Preenche o formulário de entrada ou de saída (sem enviar). */
async function fillEntry(
  page: Page,
  entry: {
    account: string;
    category: string;
    amount: string;
    description: string;
  },
) {
  await page.getByLabel('Conta').selectOption({ label: entry.account });
  await page.getByLabel('Categoria').selectOption({ label: entry.category });
  await page.getByLabel('Valor (R$)').fill(entry.amount);
  await page.getByLabel('Descrição (opcional)').fill(entry.description);
}

async function pickMember(page: Page, name: string) {
  await page.getByLabel('Membro (opcional)').fill(name.slice(0, 3));
  await page
    .getByRole('list', { name: 'Membros encontrados' })
    .getByRole('button', { name })
    .click();
}

test('A · Administrador: foto inicial e categorias', async ({ page }) => {
  await loginAs(page, run, 'ADM');

  await test.step('A1 menu completo', async () => {
    await expect(menu(page)).toHaveText([
      'Início',
      'Resumo financeiro',
      'Aprovações',
      'Lançamentos',
      'Contas e categorias',
      'Contribuições',
      'Membros',
      'Agenda',
      'EBD',
      'Cantina',
      'Congregações',
      'Usuários',
      'Papéis',
      'Trilha de auditoria',
    ]);
  });

  await test.step('A0 resumo de uma igreja nova está zerado', async () => {
    await visit(page, '/financeiro');
    const totals = page.getByRole('region', { name: 'Totais' });
    await expect(totals).toContainText(/Receita\s*R\$\s?0,00/);
    await expect(totals).toContainText(/Saldo de todas as contas\s*R\$\s?0,00/);
    await expect(page.getByText('Nada lançado no período.')).toBeVisible();
  });

  await test.step('A2 categorias padrão', async () => {
    await visit(page, '/financeiro/contas');
    await page
      .getByRole('button', { name: 'Criar as categorias padrão' })
      .click();
    const categories = page.getByRole('region', { name: 'Categorias' });
    await expect(categories.getByText('Dízimo')).toBeVisible();
    await expect(categories.getByText('Aluguel')).toBeVisible();
  });

  await test.step('A3 nome vazio na nova categoria', async () => {
    await page.getByRole('button', { name: 'Criar categoria' }).click();
    await expect(page.getByText('Informe o nome da categoria.')).toBeVisible();
  });

  await test.step('A4 criar, arquivar e mostrar arquivada', async () => {
    const categories = page.getByRole('region', { name: 'Categorias' });
    await page.locator('#categoria-nome').fill('Campanha E2E');
    await page.getByRole('button', { name: 'Criar categoria' }).click();
    const item = categories
      .getByRole('listitem')
      .filter({ hasText: 'Campanha E2E' });
    await item.getByRole('button', { name: 'Arquivar' }).click();
    await dialog(page).getByRole('button', { name: 'Arquivar' }).click();
    await expect(item).toHaveCount(0);
    await categories.getByLabel('Mostrar arquivadas').check();
    await expect(item).toContainText('Arquivada');
  });
});

test('B · Tesoureiro da Sede: contas, entrada, saída e cancelamento', async ({
  page,
}) => {
  await loginAs(page, run, 'TS');

  await test.step('B1 menu do Tesoureiro', async () => {
    await expect(menu(page)).toHaveText([
      'Início',
      'Resumo financeiro',
      'Lançamentos',
      'Contas e categorias',
      'Contribuições',
      'Agenda',
      'Caixa da EBD',
      'Caixa da Cantina',
      'Congregações',
    ]);
    await expect(page.getByText('Tesoureiro · Sede')).toBeVisible();
  });

  await test.step('B2 categorias só para leitura', async () => {
    await visit(page, '/financeiro/contas');
    const categories = page.getByRole('region', { name: 'Categorias' });
    await expect(categories.getByText('Dízimo')).toBeVisible();
    await expect(categories.getByRole('button')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'Nova categoria' }),
    ).toHaveCount(0);
  });

  await test.step('B3 conta nova só na Sede', async () => {
    await expect(page.locator('#conta-congregacao option')).toHaveText([
      'Sede',
    ]);
    await page.locator('#conta-nome').fill('Caixa Sede E2E');
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(accountItem(page, 'Caixa Sede E2E')).toContainText(
      brl('0,00'),
    );
  });

  await test.step('B4 renomear e arquivar uma conta', async () => {
    await page.locator('#conta-nome').fill('Banco Sede E2E');
    await page.getByLabel('Tipo').selectOption('BANK');
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await accountItem(page, 'Banco Sede E2E')
      .getByRole('button', { name: 'Renomear' })
      .click();
    await dialog(page).getByLabel('Nome').fill('Banco Sede E2E 2');
    await dialog(page).getByRole('button', { name: 'Salvar' }).click();
    const renamed = accountItem(page, 'Banco Sede E2E 2');
    await renamed.getByRole('button', { name: 'Arquivar' }).click();
    await expect(dialog(page)).toContainText('nada é apagado');
    await dialog(page).getByRole('button', { name: 'Arquivar' }).click();
    await expect(renamed).toHaveCount(0);
    await page
      .getByRole('region', { name: 'Contas' })
      .getByLabel('Mostrar arquivadas')
      .check();
    await expect(renamed).toContainText('Arquivada');
  });

  await test.step('B5 saldo inicial vira pedido e não muda o saldo', async () => {
    await accountItem(page, 'Caixa Sede E2E')
      .getByRole('button', { name: 'Saldo inicial' })
      .click();
    await expect(dialog(page)).toContainText('depois que a sede aprovar');
    await dialog(page).getByLabel('Valor (R$)').fill('1.000,00');
    await dialog(page).getByRole('button', { name: 'Pedir à sede' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(accountItem(page, 'Caixa Sede E2E')).toContainText(
      brl('0,00'),
    );
  });

  await test.step('B6 entrada vazia mostra os erros', async () => {
    await visit(page, '/financeiro/lancamentos/entrada');
    await page.getByRole('button', { name: 'Registrar a entrada' }).click();
    await expect(
      page.getByText('Corrija os campos destacados e tente de novo.'),
    ).toBeVisible();
    await expect(page.getByText('Escolha a conta.')).toBeVisible();
    await expect(page.getByText('Escolha a categoria.')).toBeVisible();
    await expect(page.getByText('Informe o valor.')).toBeVisible();
  });

  await test.step('B7 valor e data inválidos', async () => {
    await page.getByLabel('Valor (R$)').fill('0');
    await page.getByLabel('Data').fill(dayFromToday(1));
    await page.getByRole('button', { name: 'Registrar a entrada' }).click();
    await expect(
      page.getByText(
        'O valor precisa ser maior que zero e caber no limite de um lançamento.',
      ),
    ).toBeVisible();
    await expect(
      page.getByText('A data não pode ser no futuro.'),
    ).toBeVisible();
    await page.getByLabel('Data').fill(dayFromToday(0));
  });

  await test.step('B8 conta arquivada não aparece para lançar', async () => {
    await expect(page.getByLabel('Conta').locator('option')).toHaveText([
      'Escolha…',
      'Caixa Sede E2E',
    ]);
  });

  await test.step('B9 entrada com membro vale na hora', async () => {
    await fillEntry(page, {
      account: 'Caixa Sede E2E',
      category: 'Dízimo',
      amount: '150,00',
      description: 'Dízimo da Ana',
    });
    await pickMember(page, 'Ana Teste');
    await page.getByRole('button', { name: 'Registrar a entrada' }).click();
    await expect(page.getByText('Entrada registrada.')).toBeVisible();
    const entry = row(page, 'Dízimo da Ana');
    await expect(entry).toContainText('Ana Teste');
    await expect(entry).toContainText('Confirmado');
    await expect(entry).toContainText(brl('150,00'));
  });

  for (const [id, amount, category, description] of [
    ['B10', '2.000,00', 'Aluguel', 'Aluguel de outubro'],
    ['B11', '50,00', 'Material de consumo', 'Produtos de limpeza'],
    ['B12', '10,00', 'Material de consumo', 'Pedido a cancelar'],
  ] as const) {
    await test.step(`${id} pedir saída de ${amount}`, async () => {
      await page.getByRole('link', { name: 'Pedir saída' }).click();
      await expect(
        page.getByText('Toda saída aguarda a aprovação'),
      ).toBeVisible();
      await fillEntry(page, {
        account: 'Caixa Sede E2E',
        category,
        amount,
        description,
      });
      await page.getByRole('button', { name: 'Enviar o pedido' }).click();
      await expect(page.getByText('Pedido de saída enviado.')).toBeVisible();
      const entry = row(page, description);
      await expect(entry).toContainText('Aguardando a sede');
      await expect(entry).toContainText(brl(`-${amount}`));
    });
  }

  await test.step('B12 cancelar um pedido', async () => {
    const entry = row(page, 'Pedido a cancelar');
    await entry.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog(page)).toContainText('continua no histórico');
    await dialog(page)
      .getByRole('button', { name: 'Cancelar o pedido' })
      .click();
    await expect(entry).toContainText('Cancelado');
    await expect(entry.getByRole('button')).toHaveCount(0);
  });

  await test.step('B13 filtros', async () => {
    await page
      .getByLabel('Situação')
      .selectOption({ label: 'Aguardando a sede' });
    await expect(row(page, 'Aluguel de outubro')).toHaveCount(1);
    await expect(row(page, 'Dízimo da Ana')).toHaveCount(0);
    await expect(row(page, 'Pedido a cancelar')).toHaveCount(0);
    await page.getByLabel('Situação').selectOption({ label: 'Todas' });
    await page.getByLabel('De', { exact: true }).fill('2020-01-01');
    await page.getByLabel('Até').fill('2020-01-31');
    await expect(
      page.getByText('Nenhum lançamento com esses filtros.'),
    ).toBeVisible();
    await page.getByLabel('De', { exact: true }).fill('');
    await page.getByLabel('Até').fill('');
  });

  await test.step('B14 estornar só o confirmado', async () => {
    await expect(
      row(page, 'Dízimo da Ana').getByRole('button', { name: 'Estornar' }),
    ).toBeVisible();
    await expect(
      row(page, 'Aluguel de outubro').getByRole('button', { name: 'Estornar' }),
    ).toHaveCount(0);
  });

  await test.step('B15 extrato da Ana, com aviso de auditoria', async () => {
    await visit(page, '/financeiro/contribuicoes');
    await expect(
      page.getByText('registrado na trilha de auditoria'),
    ).toBeVisible();
    await pickMember(page, 'Ana Teste');
    await expect(page.getByText('Total contribuído')).toBeVisible();
    await expect(page.getByRole('main')).toContainText(brl('150,00'));
  });

  await test.step('B16 fila da sede negada ao Tesoureiro', async () => {
    await expectDenied(page, '/financeiro/aprovacoes');
  });
});

test('C · Tesoureiro da Norte: escopo da congregação e repasse', async ({
  page,
}) => {
  await loginAs(page, run, 'TN');

  await test.step('C1 nada da Sede aparece', async () => {
    await visit(page, '/financeiro/lancamentos');
    await expect(
      page.getByText('Nenhum lançamento com esses filtros.'),
    ).toBeVisible();
    await visit(page, '/financeiro/contas');
    await expect(page.getByText('Caixa Sede E2E')).toHaveCount(0);
  });

  await test.step('C2 conta da Norte e saldo inicial', async () => {
    await expect(page.locator('#conta-congregacao option')).toHaveText([
      'Congregação Norte',
    ]);
    await page.locator('#conta-nome').fill('Caixa Norte E2E');
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await accountItem(page, 'Caixa Norte E2E')
      .getByRole('button', { name: 'Saldo inicial' })
      .click();
    await dialog(page).getByLabel('Valor (R$)').fill('300,00');
    await dialog(page).getByRole('button', { name: 'Pedir à sede' }).click();
    await expect(accountItem(page, 'Caixa Norte E2E')).toContainText(
      brl('0,00'),
    );
  });

  await test.step('C3 entrada da Norte com o Bruno', async () => {
    await visit(page, '/financeiro/lancamentos/entrada');
    await fillEntry(page, {
      account: 'Caixa Norte E2E',
      category: 'Oferta',
      amount: '80,00',
      description: 'Oferta do culto',
    });
    await pickMember(page, 'Bruno Teste');
    await page.getByRole('button', { name: 'Registrar a entrada' }).click();
    await expect(row(page, 'Oferta do culto')).toContainText('Confirmado');
  });

  await test.step('C4 destino espera a origem', async () => {
    await page.getByRole('link', { name: 'Pedir repasse' }).click();
    await expect(page.getByLabel('Entra em')).toBeDisabled();
    await expect(
      page.getByText('Escolha antes a conta de origem.'),
    ).toBeVisible();
  });

  await test.step('C5 destino só na Sede', async () => {
    await page
      .getByLabel('Sai de')
      .selectOption({ label: 'Caixa Norte E2E · Congregação Norte' });
    await expect(page.getByLabel('Entra em').locator('option')).toHaveText([
      'Escolha…',
      'Caixa Sede E2E · Sede',
    ]);
  });

  await test.step('C6 pedir repasse de 50,00', async () => {
    await page
      .getByLabel('Entra em')
      .selectOption({ label: 'Caixa Sede E2E · Sede' });
    await page.getByLabel('Valor (R$)').fill('50,00');
    await page.getByLabel('Descrição (opcional)').fill('Repasse para a sede');
    await page.getByRole('button', { name: 'Enviar o pedido' }).click();
    await expect(
      page.getByText(
        'Pedido de repasse enviado. Ele aguarda a aprovação da sede.',
      ),
    ).toBeVisible();
    const entry = row(page, 'Repasse para a sede');
    await expect(entry).toContainText('Aguardando a sede');
    await expect(entry).toContainText(brl('-50,00'));
  });

  await test.step('C7 resumo só da Norte, sem filtro de congregação', async () => {
    await visit(page, '/financeiro');
    await expect(page.getByRole('region', { name: 'Totais' })).toContainText(
      /Receita\s*R\$\s?80,00/,
    );
    await expect(page.getByLabel('Congregação', { exact: true })).toHaveCount(
      0,
    );
  });
});

test('D · Diretoria: a fila da sede', async ({ page }) => {
  await loginAs(page, run, 'DIR');

  await test.step('D1 menu e nada de lançar', async () => {
    await expect(menu(page)).toHaveText([
      'Início',
      'Resumo financeiro',
      'Aprovações',
      'Lançamentos',
      'Contas e categorias',
      'Contribuições',
      'Membros',
      'Agenda',
      'EBD',
      'Cantina',
      'Congregações',
      'Trilha de auditoria',
    ]);
    await visit(page, '/financeiro/lancamentos');
    await expect(page.getByRole('link', { name: 'Nova entrada' })).toHaveCount(
      0,
    );
    await expect(page.getByRole('link', { name: 'Pedir repasse' })).toHaveCount(
      0,
    );
    await visit(page, '/financeiro/contas');
    await expect(page.getByRole('heading', { name: 'Nova conta' })).toHaveCount(
      0,
    );
  });

  await test.step('D2 a fila: 5 pedidos, repasse num cartão só', async () => {
    await visit(page, '/financeiro');
    await expect(page.getByText('5 pedidos aguardam a sede.')).toBeVisible();
    await page.getByRole('link', { name: 'Ver a fila' }).click();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(5);
    const transfer = card(page, 'Repasse para a sede');
    await expect(transfer).toContainText(/Sai de\s*Caixa Norte E2E/);
    await expect(transfer).toContainText(/Entra em\s*Caixa Sede E2E/);
    await expect(card(page, 'Pedido a cancelar')).toHaveCount(0);
  });

  await test.step('D3 aprovar o saldo inicial da Sede', async () => {
    await card(page, 'Saldo inicial')
      .filter({ hasText: brl('1.000,00') })
      .getByRole('button', { name: 'Aprovar' })
      .click();
    await expect(dialog(page)).toContainText('só um estorno corrige');
    await dialog(page).getByRole('button', { name: 'Aprovar' }).click();
    await expect(
      page.getByText('Pedido aprovado. Já conta no saldo.'),
    ).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(4);
  });

  await test.step('D4 saldo insuficiente aparece no diálogo', async () => {
    await card(page, 'Aluguel de outubro')
      .getByRole('button', { name: 'Aprovar' })
      .click();
    await dialog(page).getByRole('button', { name: 'Aprovar' }).click();
    await expect(dialog(page).getByRole('alert')).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Voltar' }).click();
    await expect(card(page, 'Aluguel de outubro')).toHaveCount(1);
  });

  await test.step('H2 teclado: Esc fecha e o foco volta ao botão', async () => {
    const reject = card(page, 'Aluguel de outubro').getByRole('button', {
      name: 'Recusar',
    });
    await reject.focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByLabel('Motivo')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(reject).toBeFocused();
  });

  await test.step('D5 recusar exige motivo', async () => {
    await card(page, 'Aluguel de outubro')
      .getByRole('button', { name: 'Recusar' })
      .click();
    await dialog(page).getByRole('button', { name: 'Recusar' }).click();
    await expect(
      dialog(page).getByText(
        'Informe o motivo: quem pediu precisa saber o porquê.',
      ),
    ).toBeVisible();
    await dialog(page).getByLabel('Motivo').fill('Teste: sem saldo');
    await dialog(page).getByRole('button', { name: 'Recusar' }).click();
    await expect(
      page.getByText('Pedido recusado. Quem pediu verá o motivo.'),
    ).toBeVisible();
  });

  await test.step('D6 aprovar o resto, repasse num clique', async () => {
    for (const which of [
      card(page, 'Produtos de limpeza'),
      card(page, 'Saldo inicial').filter({ hasText: brl('300,00') }),
      card(page, 'Repasse para a sede'),
    ]) {
      await which.getByRole('button', { name: 'Aprovar' }).click();
      await dialog(page).getByRole('button', { name: 'Aprovar' }).click();
      await expect(which).toHaveCount(0);
    }
    await expect(
      page.getByText('Nenhum pedido aguardando. Tudo em dia.'),
    ).toBeVisible();
  });

  await test.step('D7 saldos das contas', async () => {
    await visit(page, '/financeiro/contas');
    await expect(accountItem(page, 'Caixa Sede E2E')).toContainText(
      brl('1.150,00'),
    );
    await expect(accountItem(page, 'Caixa Norte E2E')).toContainText(
      brl('330,00'),
    );
  });

  await test.step('D8 resumo da igreja toda', async () => {
    await visit(page, '/financeiro');
    const totals = page.getByRole('region', { name: 'Totais' });
    await expect(totals).toContainText(/Receita\s*R\$\s?230,00/);
    await expect(totals).toContainText(/Despesa\s*R\$\s?50,00/);
    await expect(totals).toContainText(/Resultado\s*R\$\s?180,00/);
    await expect(totals).toContainText(
      /Saldo de todas as contas\s*R\$\s?1\.480,00/,
    );
    await expect(totals).toContainText(
      /entraram\s*R\$\s?50,00\s*e saíram\s*R\$\s?50,00/,
    );
    await expect(totals).toContainText(
      /Saldos iniciais\s*confirmados:\s*R\$\s?1\.300,00/,
    );
    const byCongregation = page.getByRole('region', {
      name: 'Por congregação',
    });
    await expect(byCongregation).toContainText('Sede');
    await expect(byCongregation).toContainText('Congregação Norte');
  });

  await test.step('D9 filtro da Norte', async () => {
    await page
      .getByLabel('Congregação', { exact: true })
      .selectOption({ label: 'Congregação Norte' });
    const totals = page.getByRole('region', { name: 'Totais' });
    await expect(totals).toContainText(/Receita\s*R\$\s?80,00/);
    await expect(totals).toContainText(
      /Saldo de todas as contas\s*R\$\s?330,00/,
    );
  });

  await test.step('D10 extratos da Ana e do Bruno', async () => {
    await visit(page, '/financeiro/contribuicoes');
    await pickMember(page, 'Ana Teste');
    await expect(page.getByRole('main')).toContainText(brl('150,00'));
    await page.getByRole('link', { name: 'Outro membro' }).click();
    await pickMember(page, 'Bruno Teste');
    await expect(page.getByRole('main')).toContainText(brl('80,00'));
  });

  await test.step('D11 a Diretoria não lança', async () => {
    await visit(page, '/financeiro/lancamentos/entrada');
    await expect(
      page.getByText('Não há conta ativa em que você possa lançar.'),
    ).toBeVisible();
  });
});

test('E · Tesoureiro da Sede: o que a decisão devolveu', async ({ page }) => {
  await loginAs(page, run, 'TS');
  await visit(page, '/financeiro/lancamentos');

  await test.step('E1 recusado com o motivo', async () => {
    const entry = row(page, 'Aluguel de outubro');
    await expect(entry).toContainText('Recusado');
    await expect(entry).toContainText('motivo da recusa: Teste: sem saldo');
  });

  await test.step('E2 repasse não se estorna; saldo inicial sim', async () => {
    const transfer = row(page, 'Repasse para a sede');
    await expect(transfer).toContainText('Confirmado');
    await expect(
      transfer.getByRole('button', { name: 'Estornar' }),
    ).toHaveCount(0);
    await expect(
      row(page, 'Saldo inicial')
        .filter({ hasText: brl('1.000,00') })
        .getByRole('button', { name: 'Estornar' }),
    ).toBeVisible();
  });

  await test.step('E3 estorno: motivo, data e pedido', async () => {
    await row(page, 'Dízimo da Ana')
      .getByRole('button', { name: 'Estornar' })
      .click();
    const confirm = dialog(page).getByRole('button', {
      name: 'Pedir o estorno',
    });
    await confirm.click();
    await expect(
      dialog(page).getByText('Informe o motivo do estorno.'),
    ).toBeVisible();
    await dialog(page).getByLabel('Motivo').fill('Teste de estorno');
    // Data anterior ao lançamento: o `min` do campo faz o próprio navegador barrar o envio (antes da regra do React).
    const date = dialog(page).getByLabel('Data do estorno');
    await date.fill(dayFromToday(-1));
    await confirm.click();
    await expect(dialog(page)).toBeVisible();
    expect(
      await date.evaluate(
        (el) => (el as HTMLInputElement).validity.rangeUnderflow,
      ),
    ).toBe(true);
    await date.fill(dayFromToday(0));
    await confirm.click();
    await expect(dialog(page)).toHaveCount(0);
  });

  await test.step('E4 o lançamento estornado não oferece outro estorno', async () => {
    const original = row(page, 'Dízimo da Ana').filter({
      hasText: 'Confirmado',
    });
    await expect(original).toContainText('Estornado');
    await expect(
      original.getByRole('button', { name: 'Estornar' }),
    ).toHaveCount(0);
  });
});

test('F · Administrador: quem pede nunca aprova', async ({ page }) => {
  await loginAs(page, run, 'ADM');

  await test.step('F1 o Administrador pede uma saída', async () => {
    await visit(page, '/financeiro/lancamentos/saida');
    await fillEntry(page, {
      account: 'Caixa Sede E2E',
      category: 'Material de consumo',
      amount: '20,00',
      description: 'Pedido do administrador',
    });
    await page.getByRole('button', { name: 'Enviar o pedido' }).click();
    await expect(row(page, 'Pedido do administrador')).toContainText(
      'Aguardando a sede',
    );
  });

  await test.step('F2 o próprio pedido sem botões; o estorno com botões', async () => {
    await visit(page, '/financeiro/aprovacoes');
    const own = card(page, 'Pedido do administrador');
    await expect(own).toContainText(
      'Você fez este pedido. Outra pessoa da sede decide.',
    );
    await expect(own.getByRole('button')).toHaveCount(0);
    await expect(
      card(page, 'Estorno').getByRole('button', { name: 'Aprovar' }),
    ).toBeVisible();
  });

  await test.step('F3 a Diretoria aprova os dois', async () => {
    await logout(page);
    await loginAs(page, run, 'DIR');
    await visit(page, '/financeiro/aprovacoes');
    for (const text of ['Pedido do administrador', 'Estorno']) {
      await card(page, text).getByRole('button', { name: 'Aprovar' }).click();
      await dialog(page).getByRole('button', { name: 'Aprovar' }).click();
      await expect(card(page, text)).toHaveCount(0);
    }
    await visit(page, '/financeiro/contas');
    await expect(accountItem(page, 'Caixa Sede E2E')).toContainText(
      brl('980,00'),
    );
  });

  await test.step('F4 o extrato da Ana desconta o estorno', async () => {
    await visit(page, `/financeiro/contribuicoes/${run.members.ana}`);
    const statement = page.getByRole('region', { name: 'Ana Teste' });
    await expect(statement).toContainText(/Total contribuído\s*R\$\s?0,00/);
    await expect(statement).toContainText(brl('150,00'));
    await expect(statement).toContainText(brl('-150,00'));
  });
});

test('G · Dirigente da Norte e Secretário: o que não devem ver', async ({
  page,
}) => {
  await loginAs(page, run, 'DN');

  await test.step('G1 menu do Dirigente, sem Aprovações', async () => {
    await expect(menu(page)).toHaveText([
      'Início',
      'Resumo financeiro',
      'Lançamentos',
      'Contas e categorias',
      'Contribuições',
      'Membros',
      'Agenda',
      'EBD',
      'Cantina',
      'Congregações',
    ]);
  });

  await test.step('G2 só lançamentos da Norte, sem botões de lançar', async () => {
    await visit(page, '/financeiro/lancamentos');
    await expect(row(page, 'Oferta do culto')).toHaveCount(1);
    await expect(row(page, 'Dízimo da Ana')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Nova entrada' })).toHaveCount(
      0,
    );
  });

  await test.step('G3 fila da sede negada', async () => {
    await expectDenied(page, '/financeiro/aprovacoes');
  });

  await test.step('G4 extrato do Bruno sim, da Ana (Sede) não', async () => {
    await visit(page, `/financeiro/contribuicoes/${run.members.bruno}`);
    await expect(page.getByRole('main')).toContainText(brl('80,00'));
    await expectDenied(page, `/financeiro/contribuicoes/${run.members.ana}`);
    await expect(page.getByText('Total contribuído')).toHaveCount(0);
  });

  await test.step('G5 Secretário não vê o financeiro', async () => {
    await logout(page);
    await loginAs(page, run, 'SEC');
    await expect(menu(page)).toHaveText([
      'Início',
      'Membros',
      'Agenda',
      'Congregações',
    ]);
    await expectDenied(page, '/financeiro');
  });
});

test('H · Celular e identidade da igreja', async ({ page }) => {
  await test.step('H3 marca na entrada e na aba', async () => {
    await visit(page, '/entrar');
    await expect(page).toHaveTitle('Assembleia de Deus em Santa Alexandrina');
    // A entrada tem duas marcas (a compacta do celular e a grande do computador, ADR 0034): vale a que está à vista.
    await expect(
      page
        .getByText('Assembleia de Deus em Santa Alexandrina')
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
      'href',
      '/favicon.png',
    );
  });

  await test.step('H1 celular: sem rolagem lateral e menu recolhível', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAs(page, run, 'DIR');
    for (const path of [
      '/financeiro',
      '/financeiro/aprovacoes',
      '/financeiro/lancamentos',
      '/financeiro/contas',
    ]) {
      await visit(page, path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(fits, `${path} rola para o lado no celular`).toBe(true);
    }
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
    await menu(page).filter({ hasText: 'Resumo financeiro' }).click();
    await expect(page).toHaveURL(/\/financeiro$/);
    await expect(
      page.getByRole('button', { name: 'Mais', exact: true }),
    ).toBeVisible();
  });
});
