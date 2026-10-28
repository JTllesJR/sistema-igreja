import { expect, test, type Page } from '@playwright/test';
import { loginAs, menu, readRun, type RunData, visit } from './support';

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

test('E2 · Tesoureira da Sede: não vê a EBD', async ({ page }) => {
  await loginAs(page, run, 'TS');
  await expect(menu(page).filter({ hasText: 'EBD' })).toHaveCount(0);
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
