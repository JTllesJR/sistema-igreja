import { expect, test, type Page } from '@playwright/test';
import {
  brl,
  dayFromToday,
  loginAs,
  menu,
  readRun,
  type RunData,
  visit,
} from './support';

/*
 * Fatia 8: EBD, cadastros (ADR 0025). Roda depois de `agenda.e2e.ts` e parte da Ana Teste (membro da Sede, da semente).
 * A Secretária da EBD (Sede) cadastra classes, matricula um membro e um não membro, muda um aluno de classe, põe um
 * professor e abre o mandato de superintendente; a Tesoureira não vê a EBD; o Dirigente da Norte só vê a Norte.
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
test.beforeAll(() => {
  run = readRun();
});

const main = (page: Page) => page.getByRole('main');
const students = (page: Page) =>
  page.getByRole('list', { name: 'Alunos da classe' });

/** Busca e escolhe um membro no campo `label` (a busca da EBD responde a partir de 2 letras). */
async function pick(page: Page, label: string, name: string) {
  await page.getByLabel(label, { exact: true }).fill(name.slice(0, 3));
  await page
    .getByRole('list', { name: 'Membros encontrados' })
    .getByRole('button', { name })
    .click();
}

test('E1 · Secretária da EBD: classes, alunos, professor e cargo', async ({
  page,
}) => {
  await loginAs(page, run, 'EBD');

  await test.step('E1.1 só a EBD no menu, sem financeiro nem membros', async () => {
    await expect(menu(page)).toHaveText(['Início', 'EBD', 'Congregações']);
    await visit(page, '/ebd');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Escola Bíblica Dominical' }),
    ).toBeVisible();
    await expect(main(page)).toContainText('Nenhuma classe ainda.');
  });

  await test.step('E1.2 cadastra duas classes', async () => {
    for (const name of ['Adultos', 'Jovens']) {
      await page.getByLabel('Nova classe').fill(name);
      await page.getByRole('button', { name: 'Cadastrar classe' }).click();
      await expect(
        page.getByRole('list', { name: 'Lista de classes' }),
      ).toContainText(name);
    }
    // Nome repetido (sem caixa) é recusado pela API.
    await page.getByLabel('Nova classe').fill('ADULTOS');
    await page.getByRole('button', { name: 'Cadastrar classe' }).click();
    await expect(main(page)).toContainText(
      'Já existe uma classe com este nome',
    );
  });

  await test.step('E1.3 matricula um membro e um não membro', async () => {
    await page.getByRole('link', { name: 'Adultos' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Classe Adultos' }),
    ).toBeVisible();
    await expect(main(page)).toContainText('seu acesso a esta lista fica');

    await pick(page, 'Membro', 'Ana Teste');
    await page.getByRole('button', { name: 'Matricular' }).click();
    await expect(students(page)).toContainText('Ana Teste');

    await page.getByLabel('Não é membro').check();
    await page.getByLabel('Nome', { exact: true }).fill('Visitante E2E');
    await page.getByLabel('Telefone (opcional)').fill('123');
    await page.getByRole('button', { name: 'Matricular' }).click();
    await expect(page.getByText('Informe o telefone com DDD.')).toBeVisible();
    await page.getByLabel('Telefone (opcional)').fill('(81) 99999-8888');
    await page.getByRole('button', { name: 'Matricular' }).click();
    await expect(students(page)).toContainText('Visitante E2E');
    await expect(students(page)).toContainText('Não membro');
    await expect(students(page)).toContainText('(81) 99999-8888');
  });

  await test.step('E1.4 muda o não membro para os Jovens', async () => {
    await students(page)
      .getByRole('listitem')
      .filter({ hasText: 'Visitante E2E' })
      .getByRole('button', { name: 'Mudar de classe ou saída' })
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Para').selectOption({ label: 'Classe Jovens' });
    await dialog.getByRole('button', { name: 'Mudar de classe' }).click();
    await expect(main(page)).toContainText(
      'Visitante E2E foi para a classe Jovens.',
    );
    await expect(students(page)).not.toContainText('Visitante E2E');
    await expect(students(page)).toContainText('Ana Teste');
  });

  await test.step('E1.5 põe a Ana como professora da classe', async () => {
    await pick(page, 'Professor(a)', 'Ana Teste');
    await page.getByRole('button', { name: 'Adicionar professor' }).click();
    await expect(
      page.getByRole('list', { name: 'Professores da classe' }),
    ).toContainText('Ana Teste');
  });

  await test.step('E1.6 abre o mandato de superintendente; o mesmo cargo de novo é recusado', async () => {
    await page.getByRole('link', { name: 'Voltar para a EBD' }).click();
    await page.getByRole('link', { name: 'Cargos e mandatos' }).click();
    const superintendent = page.getByRole('region', {
      name: '1º superintendente',
    });
    await expect(superintendent).toContainText('Vago.');

    await pick(page, 'Membro', 'Ana Teste');
    await page.getByRole('button', { name: 'Abrir mandato' }).click();
    await expect(superintendent).toContainText('Ana Teste');

    await pick(page, 'Membro', 'Ana Teste');
    await page.getByRole('button', { name: 'Abrir mandato' }).click();
    await expect(main(page)).toContainText('Encerre o mandato anterior');
  });
});

test('E2 · Tesoureira da Sede: não vê a EBD (só o caixa dela)', async ({
  page,
}) => {
  await loginAs(page, run, 'TS');
  await expect(menu(page).filter({ hasText: /^EBD$/ })).toHaveCount(0);
  await expect(menu(page).filter({ hasText: 'Caixa da EBD' })).toHaveCount(1);
  await visit(page, '/ebd');
  await expect(main(page)).toContainText(
    'Você não acompanha a EBD de nenhuma congregação.',
  );
});

test('E3 · Dirigente da Norte: só a EBD da Norte', async ({ page }) => {
  await loginAs(page, run, 'DN');
  await visit(page, '/ebd');
  await expect(main(page)).toContainText('da Congregação Norte');
  await expect(main(page)).toContainText('Nenhuma classe ainda.');
  await expect(page.getByLabel('Congregação')).toHaveCount(0);
});

test('E4 · Secretária da EBD: o domingo, a chamada, o fechamento e o Relatório Dominical', async ({
  page,
}) => {
  // Os alunos foram matriculados hoje (E1): o domingo é de hoje, para eles estarem na chamada.
  const today = dayFromToday(0);
  const br = today.split('-').reverse().join('/');
  const adultos = page.getByRole('region', { name: 'Classe Adultos' });
  const jovens = page.getByRole('region', { name: 'Classe Jovens' });
  await loginAs(page, run, 'EBD');

  await test.step('E4.1 abre o domingo e lança as duas classes', async () => {
    await visit(page, '/ebd');
    await page.getByLabel('Data', { exact: true }).fill(today);
    await page.getByRole('button', { name: 'Abrir o domingo' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: `Domingo ${br}` }),
    ).toBeVisible();

    await adultos.getByLabel('Ana Teste').check();
    await adultos.getByLabel('Visitantes').fill('2');
    await adultos.getByLabel('Oferta (R$)').fill('15,00');
    await adultos.getByRole('button', { name: 'Salvar a classe' }).click();
    await expect(main(page)).toContainText('Classe Adultos lançada.');

    await jovens.getByLabel('Visitante E2E').check();
    await jovens.getByRole('button', { name: 'Salvar a classe' }).click();
    await expect(main(page)).toContainText('Classe Jovens lançada.');
    await expect(adultos).toContainText('1 de 1 presentes');
  });

  await test.step('E4.2 fecha: nada mais se lança', async () => {
    await page.getByRole('button', { name: 'Fechar o domingo' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Fechar' })
      .click();
    await expect(main(page)).toContainText(`Domingo ${br} fechado.`);
    await expect(
      adultos.getByRole('button', { name: 'Salvar a classe' }),
    ).toHaveCount(0);
    await expect(adultos.getByLabel('Ana Teste')).toBeDisabled();
  });

  await test.step('E4.3 o Relatório Dominical com o título exato, a diretoria e o quadro', async () => {
    await page.getByRole('link', { name: 'Relatório Dominical' }).click();
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: `Relatório da Escola Dominical da Assembleia de Deus em Santa Alexandrina. Dia ${br}.`,
      }),
    ).toBeVisible();
    await expect(main(page)).toContainText('1º superintendente: Ana Teste');
    const total = page.getByRole('row', { name: /^Total/ });
    // 2 matriculados, 2 presentes, 0 ausentes, 2 visitantes, total 4, R$ 15,00.
    await expect(total).toContainText(/2\s*2\s*0\s*2\s*4/);
    await expect(total).toContainText('15,00');
    await expect(main(page)).toContainText('Primeiro domingo com lançamentos');
  });

  await test.step('E4.4 reabre com motivo', async () => {
    await page.getByRole('link', { name: 'Voltar para o domingo' }).click();
    await page.getByRole('button', { name: 'Reabrir' }).click();
    await page
      .getByRole('dialog')
      .getByLabel('Motivo')
      .fill('Faltou um visitante');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Reabrir' })
      .click();
    await expect(main(page)).toContainText('Reaberto: Faltou um visitante');
    await expect(
      adultos.getByRole('button', { name: 'Salvar a classe' }),
    ).toBeVisible();
  });
});

test('E5 · Secretária da EBD: as ofertas do domingo fechado no caixa, uma saída estornada e as revistas', async ({
  page,
}) => {
  const today = dayFromToday(0);
  const br = today.split('-').reverse().join('/');
  const balance = page.getByRole('region', { name: 'Saldo' });
  await loginAs(page, run, 'EBD');

  await test.step('E5.1 o domingo reaberto não conta; fechado, a oferta entra no caixa', async () => {
    await visit(page, '/ebd');
    await page.getByRole('link', { name: 'Caixa' }).click();
    await expect(balance).toContainText(brl('0,00'));
    await page.getByRole('link', { name: 'Voltar para a EBD' }).click();
    await page
      .getByRole('list', { name: 'Domingos recentes' })
      .getByRole('link', { name: br })
      .click();
    await page.getByRole('button', { name: 'Fechar o domingo' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Fechar' })
      .click();
    await expect(main(page)).toContainText(`Domingo ${br} fechado.`);
    await page.getByRole('link', { name: 'Voltar para a EBD' }).click();
    await page.getByRole('link', { name: 'Caixa' }).click();
    await expect(balance).toContainText(brl('15,00'));
  });

  await test.step('E5.2 saída maior que o saldo é recusada; uma saída e o estorno', async () => {
    await page.getByRole('button', { name: 'Nova saída' }).click();
    await page.getByLabel('Valor (R$)').fill('20,00');
    await page.getByLabel('Descrição').fill('Giz e papel');
    await page.getByRole('button', { name: 'Lançar' }).click();
    await expect(main(page)).toContainText('não tem saldo');
    await page.getByLabel('Valor (R$)').fill('5,00');
    await page.getByRole('button', { name: 'Lançar' }).click();
    await expect(balance).toContainText(brl('10,00'));

    const expense = page
      .getByRole('list', { name: 'Extrato do caixa' })
      .getByRole('listitem')
      .filter({ hasText: 'Giz e papel' });
    await expense.getByRole('button', { name: 'Estornar' }).click();
    await page
      .getByRole('dialog')
      .getByLabel('Motivo')
      .fill('Comprado pela Tesouraria');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Estornar' })
      .click();
    await expect(balance).toContainText(brl('15,00'));
    await expect(expense).toContainText('Estornado');
  });

  await test.step('E5.3 revistas: chegam 20, 5 vão para os Adultos, entregar a mais é recusado', async () => {
    await page.getByRole('link', { name: 'Voltar para a EBD' }).click();
    await page.getByRole('link', { name: 'Revistas' }).click();
    await page.getByLabel('Título').fill('Lições Bíblicas Adultos');
    await page.getByLabel('Quantidade').fill('20');
    await page.getByRole('button', { name: 'Registrar' }).click();
    await expect(main(page)).toContainText(
      'Chegada de 20 revistas registrada.',
    );

    await page.getByLabel('Entrega a uma classe').check();
    await page
      .getByLabel('Classe', { exact: true })
      .selectOption({ label: 'Adultos' });
    await page.getByLabel('Quantidade').fill('25');
    await page.getByRole('button', { name: 'Registrar' }).click();
    await expect(main(page)).toContainText('Não há revistas suficientes');
    await page.getByLabel('Quantidade').fill('5');
    await page.getByRole('button', { name: 'Registrar' }).click();
    await expect(
      page.getByRole('row', { name: /Lições Bíblicas Adultos/ }),
    ).toContainText(/20s*5s*15/);
  });
});

test('E6 · Tesoureira da Sede: vê o caixa da EBD, mas não lança', async ({
  page,
}) => {
  await loginAs(page, run, 'TS');
  await menu(page).filter({ hasText: 'Caixa da EBD' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Caixa da EBD' }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Saldo' })).toContainText(
    brl('15,00'),
  );
  await expect(page.getByRole('button', { name: 'Nova saída' })).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Voltar para a EBD' }),
  ).toHaveCount(0);
});
