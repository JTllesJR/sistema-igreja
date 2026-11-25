import { expect, test, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import {
  dayFromToday,
  loginAs,
  menu,
  readRun,
  type RunData,
  visit,
} from './support';

/*
 * Fatia 5: administração. Roda depois de `membros.e2e.ts`. O Administrador cria pela TELA uma pessoa da Diretoria para a
 * igreja toda (antes a tela obrigava a escolher uma congregação), cria um papel personalizado, o atribui ao Secretário,
 * confere que o papel vale na hora e que não se exclui papel em uso. A Diretoria consulta a trilha de auditoria.
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
test.beforeAll(() => {
  run = readRun();
});

const main = (page: Page) => page.getByRole('main');
const roleCard = (page: Page, name: string) =>
  page
    .getByRole('list', { name: 'Papéis' })
    .getByRole('listitem')
    .filter({ hasText: name });
const userCard = (page: Page, name: string) =>
  main(page)
    .getByRole('listitem')
    .filter({
      has: page.getByRole('heading', { name }),
    });
const dialog = (page: Page) => page.getByRole('dialog');

test('P1 · Administrador cria pela tela uma pessoa da Diretoria para a igreja toda', async ({
  page,
}) => {
  const email = `dir2.${Date.now().toString(36)}@e2e.test`;
  let temporary = '';

  await test.step('P1.1 cadastra com "A igreja toda"', async () => {
    await loginAs(page, run, 'ADM');
    await visit(page, '/usuarios/novo');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Nome', { exact: true }).fill('Débora Diretora');
    await page.getByLabel('Papel').selectOption({ label: 'Diretoria' });
    await expect(page.getByLabel('Onde o papel vale')).toHaveValue('');
    await expect(
      page.getByLabel('Onde o papel vale').locator('option').first(),
    ).toHaveText('A igreja toda');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    const notice = page.getByRole('region', {
      name: `Senha temporária de ${email}`,
    });
    await expect(notice).toBeVisible();
    temporary = (
      await notice.getByLabel('Senha temporária').innerText()
    ).trim();
    expect(temporary.length).toBeGreaterThan(8);
  });

  await test.step('P1.2 a pessoa entra, troca a senha e vê a fila da sede', async () => {
    await page.getByRole('button', { name: 'Sair' }).click();
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Senha', { exact: true }).fill(temporary);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/trocar-senha/);
    // A senha temporária recém-digitada é reaproveitada: a tela não a pede de novo (nem o navegador cola outra).
    await expect(page.getByLabel('Senha temporária')).toHaveCount(0);
    await expect(main(page)).toContainText(
      'Usamos a senha temporária com que você acabou de entrar.',
    );
    // Senha só desta execução, gerada aqui e descartada no fim (banco de teste).
    const final = `${randomBytes(12).toString('base64url')}#Aa1`;
    await page.getByLabel('Nova senha', { exact: true }).fill(final);
    await page.getByLabel('Repita a nova senha').fill(final);
    await page.getByRole('button', { name: 'Trocar a senha' }).click();
    // Pessoa nova: o tutorial de primeiro acesso abre por cima (ADR 0030; testado no tutorial.e2e.ts).
    await page.getByRole('button', { name: 'Pular tutorial' }).click();
    // "Aprovações" só aparece para quem aprova NA SEDE: com a Diretoria numa congregação só, não apareceria.
    await expect(menu(page).filter({ hasText: 'Aprovações' })).toBeVisible();
    await expect(page.getByText('Diretoria · igreja toda')).toBeVisible();
    // A casca mostra a pessoa pelo nome, não pelo e-mail.
    await expect(page.getByText('Débora Diretora').first()).toBeVisible();
  });
});

test('P2 · Administrador: papéis padrão e um papel personalizado', async ({
  page,
}) => {
  await loginAs(page, run, 'ADM');

  await test.step('P2.1 menu com Papéis e Trilha', async () => {
    await expect(menu(page).filter({ hasText: 'Papéis' })).toBeVisible();
    await expect(
      menu(page).filter({ hasText: 'Trilha de auditoria' }),
    ).toBeVisible();
  });

  await test.step('P2.2 papel padrão só se consulta', async () => {
    await visit(page, '/papeis');
    await expect(roleCard(page, 'Tesoureiro')).toContainText('Papel padrão');
    await roleCard(page, 'Tesoureiro').getByRole('link').click();
    await expect(main(page)).toContainText('Papel padrão: não se altera');
    await expect(
      page
        .getByRole('list', { name: 'Permissões do papel' })
        .getByRole('listitem'),
      // Financeiro (3), Agenda, Congregações, Caixa da EBD e Caixa da Cantina.
    ).toHaveCount(7);
    await expect(
      page.getByRole('button', { name: 'Salvar alterações' }),
    ).toHaveCount(0);
  });

  await test.step('P2.3 novo papel: validação e permissões reservadas fora', async () => {
    await visit(page, '/papeis/novo');
    await page.getByRole('button', { name: 'Criar papel' }).click();
    await expect(page.getByText('Use de 2 a 60 caracteres.')).toBeVisible();
    await expect(
      page.getByText('Marque pelo menos uma permissão.'),
    ).toBeVisible();
    // Nem o curinga nem gerir acessos: quem os tivesse poderia dar tudo a si mesmo (ADR 0019).
    await expect(page.locator('input[value="*"]')).toHaveCount(0);
    await expect(
      page.locator('input[value="access:manage-users"]'),
    ).toHaveCount(0);
  });

  await test.step('P2.4 cria "Conferente E2E" com uma permissão', async () => {
    await page.getByLabel('Nome do papel').fill('Conferente E2E');
    await page.locator('input[value="finance:read"]').check();
    await page.getByRole('button', { name: 'Criar papel' }).click();
    await expect(page.getByRole('status')).toContainText('Papel criado.');
    await expect(roleCard(page, 'Conferente E2E')).toContainText(
      'Personalizado',
    );
    await expect(roleCard(page, 'Conferente E2E')).toContainText('1 permissão');
  });

  await test.step('P2.5 renomeia e acrescenta uma permissão', async () => {
    await roleCard(page, 'Conferente E2E').getByRole('link').click();
    await expect(page.locator('input[value="finance:read"]')).toBeChecked();
    await page.getByLabel('Nome do papel').fill('Conferente da Norte');
    await page.locator('input[value="organization:read"]').check();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByRole('status')).toContainText('Papel alterado.');
    await expect(roleCard(page, 'Conferente da Norte')).toContainText(
      '2 permissões',
    );
  });

  await test.step('P2.6 atribui ao Secretário, na Norte', async () => {
    await visit(page, '/usuarios');
    const sec = userCard(page, run.people.SEC.name);
    await sec.getByRole('button', { name: 'Atribuir papel' }).click();
    await sec
      .getByLabel('Papel')
      .selectOption({ label: 'Conferente da Norte' });
    await sec
      .getByLabel('Onde o papel vale')
      .selectOption({ label: 'Congregação Norte' });
    await sec.getByRole('button', { name: 'Atribuir', exact: true }).click();
    await expect(sec).toContainText('Conferente da Norte · Congregação Norte');
  });

  await test.step('P2.7 papel em uso não se exclui', async () => {
    await visit(page, '/papeis');
    await roleCard(page, 'Conferente da Norte').getByRole('link').click();
    await page.getByRole('button', { name: 'Excluir papel' }).click();
    await dialog(page).getByRole('button', { name: 'Excluir' }).click();
    await expect(dialog(page).getByRole('alert')).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Voltar' }).click();
  });
});

test('P3 · o papel novo vale na hora; tirado, o papel se exclui', async ({
  page,
}) => {
  await test.step('P3.1 o Secretário passa a ver o financeiro da Norte', async () => {
    await loginAs(page, run, 'SEC');
    await expect(
      menu(page).filter({ hasText: 'Resumo financeiro' }),
    ).toBeVisible();
    await visit(page, '/financeiro');
    await expect(page.getByRole('region', { name: 'Totais' })).toBeVisible();
  });

  await test.step('P3.2 o Administrador tira o papel (com confirmação) e o exclui', async () => {
    await page.getByRole('button', { name: 'Sair' }).click();
    await loginAs(page, run, 'ADM');
    await visit(page, '/usuarios');
    const sec = userCard(page, run.people.SEC.name);
    await sec
      .getByRole('listitem')
      .filter({ hasText: 'Conferente da Norte' })
      .getByRole('button', { name: 'Remover' })
      .click();
    await expect(dialog(page)).toContainText(
      'Conferente da Norte · Congregação Norte',
    );
    await dialog(page).getByRole('button', { name: 'Remover' }).click();
    await expect(sec).not.toContainText('Conferente da Norte');

    await visit(page, '/papeis');
    await roleCard(page, 'Conferente da Norte').getByRole('link').click();
    await page.getByRole('button', { name: 'Excluir papel' }).click();
    await dialog(page).getByRole('button', { name: 'Excluir' }).click();
    await expect(page.getByRole('status')).toContainText('Papel excluído.');
    await expect(roleCard(page, 'Conferente da Norte')).toHaveCount(0);
  });

  await test.step('P3.3 congregações no padrão novo, com diálogo de confirmação', async () => {
    await visit(page, '/congregacoes');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Congregações' }),
    ).toBeVisible();
    const norte = main(page)
      .getByRole('listitem')
      .filter({
        has: page.getByRole('heading', { name: 'Congregação Norte' }),
      });
    await norte.getByRole('button', { name: 'Tornar sede' }).click();
    await expect(dialog(page)).toContainText('passa a ser a sede');
    // Só confere a pergunta: mudar a sede aqui bagunçaria os testes seguintes.
    await dialog(page).getByRole('button', { name: 'Voltar' }).click();
    await expect(dialog(page)).toHaveCount(0);
  });
});

test('A1 · Diretoria consulta a trilha de auditoria', async ({ page }) => {
  await loginAs(page, run, 'DIR');
  await menu(page).filter({ hasText: 'Trilha de auditoria' }).click();

  await test.step('A1.1 a trilha, com o aviso de que a consulta fica registrada', async () => {
    await expect(main(page)).toContainText(
      'Esta consulta também fica registrada.',
    );
    await expect(main(page)).toContainText('Abriu a ficha de um membro');
  });

  await test.step('A1.2 filtro por módulo', async () => {
    await page.getByLabel('Módulo').selectOption({ label: 'Membros' });
    await page.getByRole('button', { name: 'Filtrar' }).click();
    const records = page.getByRole('region', { name: 'Registros' });
    await expect(records).toContainText('Anonimizou um membro');
    await expect(records).not.toContainText('Aprovou um pedido');
  });

  await test.step('A1.3 período invertido é barrado', async () => {
    await page.getByLabel('De', { exact: true }).fill(dayFromToday(0));
    await page.getByLabel('Até').fill(dayFromToday(-7));
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(
      page.getByText('O fim não pode ser antes do começo.'),
    ).toBeVisible();
    await page.getByLabel('Até').fill(dayFromToday(0));
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(
      page.getByText('O fim não pode ser antes do começo.'),
    ).toHaveCount(0);
  });

  await test.step('A1.4 "Só desta pessoa" e "Ver de todos"', async () => {
    await page.getByRole('button', { name: 'Só desta pessoa' }).first().click();
    await expect(main(page)).toContainText('Só as ações de');
    await page.getByRole('button', { name: 'Ver de todos' }).click();
    await expect(main(page)).not.toContainText('Só as ações de');
  });

  await test.step('A1.5 a própria consulta aparece na trilha', async () => {
    await page
      .getByLabel('Módulo')
      .selectOption({ label: 'Consultas à trilha' });
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page.getByRole('region', { name: 'Registros' })).toContainText(
      'Consultou a trilha',
    );
  });
});

test('A2 · Tesoureiro não administra; celular sem rolagem lateral', async ({
  page,
}) => {
  await test.step('A2.1 Tesoureiro: papéis e trilha negados', async () => {
    await loginAs(page, run, 'TS');
    await expect(menu(page).filter({ hasText: 'Papéis' })).toHaveCount(0);
    for (const path of ['/papeis', '/auditoria']) {
      await visit(page, path);
      await expect(main(page).getByRole('alert')).toBeVisible();
    }
  });

  await test.step('A2.2 celular: telas de administração cabem', async () => {
    await page.getByRole('button', { name: 'Sair' }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAs(page, run, 'ADM');
    for (const path of [
      '/papeis',
      '/papeis/novo',
      '/auditoria',
      '/usuarios',
      '/congregacoes',
    ]) {
      await visit(page, path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(fits, `${path} rola para o lado no celular`).toBe(true);
    }
  });
});
