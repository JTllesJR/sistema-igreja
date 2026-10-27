import { expect, test, type Page } from '@playwright/test';
import { dayFromToday, loginAs, readRun, type RunData, visit } from './support';

/*
 * Fatia 4: membros. Roda depois de `inicio.e2e.ts` e parte dos dois membros da semente (Ana na Sede, Bruno na Norte). O
 * Secretário (igreja toda) cadastra e cuida de um membro novo; o Dirigente da Norte só alcança a Norte e é quem anonimiza;
 * o Tesoureiro não lê membros (a busca mínima do financeiro é outra coisa, ADR 0015).
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
let carlos = '';
test.beforeAll(() => {
  run = readRun();
});

const main = (page: Page) => page.getByRole('main');
const memberList = (page: Page) =>
  page.getByRole('list', { name: 'Lista de membros' });
const history = (page: Page) =>
  page.getByRole('region', { name: 'História', exact: true });
const status = (page: Page) => page.getByRole('status');

test('M1 · Secretário: lista, cadastro com cargo e a vida do membro', async ({
  page,
}) => {
  await loginAs(page, run, 'SEC');

  await test.step('M1.1 lista com aviso de acesso registrado e busca', async () => {
    await visit(page, '/membros');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Membros' }),
    ).toBeVisible();
    await expect(main(page)).toContainText(
      'seu acesso a esta lista fica registrado',
    );
    await expect(memberList(page)).toContainText('Ana Teste');
    await expect(memberList(page)).toContainText('Bruno Teste');
    await page.getByLabel('Buscar pelo nome').fill('Bru');
    await expect(memberList(page)).not.toContainText('Ana Teste');
    await expect(memberList(page)).toContainText('Bruno Teste');
  });

  await test.step('M1.2 cadastro vazio e telefone inválido', async () => {
    await page.getByRole('link', { name: 'Novo membro' }).click();
    await expect(page.getByLabel('Cargo')).toHaveValue('MEMBER');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('Escolha a congregação.')).toBeVisible();
    await expect(page.getByText('Informe o nome completo.')).toBeVisible();
    await page.getByLabel('Telefone').fill('123');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('Informe o telefone com DDD')).toBeVisible();
  });

  await test.step('M1.3 cadastra um diácono na Norte', async () => {
    await page
      .getByLabel('Congregação')
      .selectOption({ label: 'Congregação Norte' });
    await page.getByLabel('Nome completo').fill('Carlos Teste');
    await page.getByLabel('Cargo').selectOption({ label: 'Diácono' });
    await page.getByLabel('Telefone').fill('(81) 99999-8888');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Carlos Teste' }),
    ).toBeVisible();
    carlos = /\/membros\/([^/]+)$/.exec(page.url())![1]!;
    await expect(main(page)).toContainText(
      'Diácono · Congregação Norte · Ativo',
    );
    await expect(main(page)).toContainText(
      'Seu acesso a esta ficha foi registrado.',
    );
    await expect(main(page)).toContainText('(81) 99999-8888');
    await expect(history(page)).toContainText(
      'Cadastrado em Congregação Norte',
    );
  });

  await test.step('M1.4 edita o cargo', async () => {
    await page.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByLabel('Cargo')).toHaveValue('DEACON');
    await page.getByLabel('Cargo').selectOption({ label: 'Presbítero' });
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(main(page)).toContainText(
      'Presbítero · Congregação Norte · Ativo',
    );
  });

  await test.step('M1.5 muda a situação', async () => {
    await page
      .getByLabel('Mudar a situação')
      .selectOption({ label: 'Afastado' });
    await page.getByRole('button', { name: 'Mudar situação' }).click();
    await expect(status(page)).toContainText(
      'Situação alterada para Afastado.',
    );
    await expect(history(page)).toContainText('Situação: Ativo → Afastado');
  });

  await test.step('M1.6 registra o batismo (a data é obrigatória)', async () => {
    await page.getByRole('button', { name: 'Registrar' }).click();
    await expect(
      page.getByText('Informe a data em que o fato ocorreu.'),
    ).toBeVisible();
    await page.getByLabel('Data em que ocorreu').fill(dayFromToday(0));
    await page.getByLabel('Observação (opcional)').fill('Culto de domingo');
    await page.getByRole('button', { name: 'Registrar' }).click();
    await expect(status(page)).toContainText('Batismo registrado na história.');
    await expect(history(page)).toContainText('Batismo');
    await expect(history(page)).toContainText('Culto de domingo');
  });

  await test.step('M1.7 transferência pede confirmação no diálogo', async () => {
    const destination = page.getByLabel('Transferir para outra congregação');
    await expect(destination.locator('option')).toHaveText([
      'Escolher',
      'Sede',
    ]);
    await destination.selectOption({ label: 'Sede' });
    await page.getByRole('button', { name: 'Transferir' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Carlos Teste passa a ser de Sede.');
    await dialog.getByRole('button', { name: 'Voltar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(main(page)).toContainText('Congregação Norte · Afastado');

    await page.getByRole('button', { name: 'Transferir' }).click();
    await dialog.getByRole('button', { name: 'Transferir' }).click();
    await expect(status(page)).toContainText('Transferido para Sede.');
    await expect(main(page)).toContainText('Presbítero · Sede · Afastado');
    await expect(history(page)).toContainText(
      'Transferência de Congregação Norte para Sede',
    );
  });

  await test.step('M1.8 o Secretário não anonimiza', async () => {
    await expect(
      page.getByRole('heading', { name: 'Apagar os dados pessoais (LGPD)' }),
    ).toHaveCount(0);
  });
});

test('M2 · Dirigente da Norte: só a Norte; anonimizar é da igreja toda', async ({
  page,
}) => {
  await loginAs(page, run, 'DN');

  await test.step('M2.1 a lista só traz a Norte', async () => {
    await visit(page, '/membros');
    await expect(memberList(page)).toContainText('Bruno Teste');
    await expect(memberList(page)).not.toContainText('Ana Teste');
    // Carlos foi transferido para a Sede no M1.
    await expect(memberList(page)).not.toContainText('Carlos Teste');
  });

  await test.step('M2.2 ficha da Sede aberta à mão: negada', async () => {
    await visit(page, `/membros/${carlos}`);
    await expect(main(page).getByRole('alert')).toBeVisible();
    await expect(page.getByText('Carlos Teste')).toHaveCount(0);
  });

  await test.step('M2.3 o Dirigente edita a Norte, mas não anonimiza', async () => {
    await visit(page, `/membros/${run.members.bruno}`);
    await expect(page.getByRole('link', { name: 'Editar' })).toBeVisible();
    // Irreversível: exige `members:anonymize` na igreja toda (member-access.ts), e ele só a tem na Norte.
    await expect(
      page.getByRole('button', { name: 'Apagar os dados pessoais…' }),
    ).toHaveCount(0);
  });

  await test.step('M2.4 o Administrador anonimiza, digitando a palavra', async () => {
    await page.getByRole('button', { name: 'Sair' }).click();
    await loginAs(page, run, 'ADM');
    await visit(page, `/membros/${run.members.bruno}`);
    await page
      .getByRole('button', { name: 'Apagar os dados pessoais…' })
      .click();
    const confirm = page.getByRole('button', {
      name: 'Apagar definitivamente',
    });
    await expect(confirm).toBeDisabled();
    await page
      .getByLabel('Para confirmar, digite ANONIMIZAR')
      .fill('anonimizar');
    await expect(confirm).toBeDisabled();
    await page
      .getByLabel('Para confirmar, digite ANONIMIZAR')
      .fill('ANONIMIZAR');
    await confirm.click();
    await expect(status(page)).toContainText('Dados pessoais apagados.');
    await expect(main(page)).toContainText('foram apagados (anonimizados)');
    await expect(main(page)).not.toContainText('Bruno Teste');
    await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0);
  });

  await test.step('M2.5 o anonimizado some da lista', async () => {
    await visit(page, '/membros');
    await expect(main(page)).not.toContainText('Bruno Teste');
  });
});

test('M3 · Tesoureiro não lê membros; celular sem rolagem lateral', async ({
  page,
}) => {
  await test.step('M3.1 Tesoureiro abre /membros à mão: negado', async () => {
    await loginAs(page, run, 'TS');
    await visit(page, '/membros');
    await expect(main(page).getByRole('alert')).toBeVisible();
    await expect(memberList(page)).toHaveCount(0);
  });

  await test.step('M3.2 celular: lista e ficha cabem na tela', async () => {
    await page.getByRole('button', { name: 'Sair' }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAs(page, run, 'SEC');
    for (const path of ['/membros', `/membros/${carlos}`, '/membros/novo']) {
      await visit(page, path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(fits, `${path} rola para o lado no celular`).toBe(true);
    }
  });
});
