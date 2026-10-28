import { expect, test, type Page } from '@playwright/test';
import {
  dayFromToday,
  loginAs,
  menu,
  readRun,
  type RunData,
  visit,
} from './support';

/*
 * Fatia 7: agenda (ADR 0024). Roda depois de `administracao.e2e.ts`. O Secretário (igreja toda) cadastra um culto semanal
 * na Sede, recebe o aviso de conflito de local, cancela uma data só e exclui um evento; a Tesoureira da Sede só lê; o
 * Dirigente da Norte só cadastra e só vê a Norte. Os eventos começam HOJE, para caírem na semana que a agenda abre.
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
test.beforeAll(() => {
  run = readRun();
});

const TODAY = dayFromToday(0);
const NEXT_WEEK = dayFromToday(7);
const br = (day: string) => day.split('-').reverse().join('/');

const main = (page: Page) => page.getByRole('main');
const period = (page: Page) =>
  page.getByRole('region', { name: /de \d{4}$|^\d{4}$/ });

/** Abre o formulário e espera ele chegar: a agenda também tem um campo "Congregação" (o filtro). */
async function newEvent(page: Page) {
  await page.getByRole('link', { name: 'Novo evento' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Novo evento' }),
  ).toBeVisible();
}

async function fillEvent(
  page: Page,
  event: { title: string; start: string; end: string; location: string },
) {
  await page.getByLabel('Título').fill(event.title);
  await page.getByLabel('Início (dia)').fill(TODAY);
  await page.getByLabel('Início (hora)').fill(event.start);
  await page.getByLabel('Fim (hora)').fill(event.end);
  await page.getByLabel('Local').fill(event.location);
}

test('A1 · Secretário: cadastra, recebe o aviso de conflito e cancela uma data só', async ({
  page,
}) => {
  await loginAs(page, run, 'SEC');

  await test.step('A1.1 a agenda no menu, ainda vazia', async () => {
    await expect(menu(page).filter({ hasText: 'Agenda' })).toHaveCount(1);
    await visit(page, '/agenda');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Agenda' }),
    ).toBeVisible();
    await expect(period(page)).toContainText('Nenhum evento neste período.');
  });

  await test.step('A1.2 formulário vazio acusa congregação e título', async () => {
    await newEvent(page);
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('Escolha a congregação.')).toBeVisible();
    await expect(page.getByText('Informe o título.')).toBeVisible();
  });

  await test.step('A1.3 culto toda semana na Sede', async () => {
    await page.getByLabel('Congregação').selectOption({ label: 'Sede' });
    await fillEvent(page, {
      title: 'Culto da família',
      start: '19:00',
      end: '21:00',
      location: 'Templo',
    });
    await page.getByLabel('Repetir', { exact: true }).selectOption({
      label: 'Toda semana',
    });
    await page.getByLabel('Responsável').fill('Pr. Teste');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(main(page)).toContainText(
      '"Culto da família" foi salvo na agenda.',
    );
    await expect(
      period(page).getByRole('link', { name: 'Culto da família' }),
    ).toBeVisible();
  });

  await test.step('A1.4 mesmo local e horário: avisa, e trocar o local resolve', async () => {
    await newEvent(page);
    await page.getByLabel('Congregação').selectOption({ label: 'Sede' });
    await fillEvent(page, {
      title: 'Ensaio do coral',
      start: '20:00',
      end: '22:00',
      // Sem caixa: "templo" é o mesmo lugar que "Templo".
      location: 'templo',
    });
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(
      page.getByText('Já tem evento no mesmo local e horário'),
    ).toBeVisible();
    await expect(main(page)).toContainText('Culto da família');
    await expect(
      page.getByRole('button', { name: 'Salvar mesmo assim' }),
    ).toBeVisible();

    await page.getByLabel('Local').fill('Salão');
    await expect(
      page.getByText('Já tem evento no mesmo local e horário'),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(main(page)).toContainText(
      '"Ensaio do coral" foi salvo na agenda.',
    );
  });

  await test.step('A1.5 cancela só a data da semana que vem', async () => {
    await page.getByRole('button', { name: 'Próximo' }).click();
    await expect(
      period(page).getByRole('link', { name: 'Ensaio do coral' }),
    ).toHaveCount(0);
    await period(page).getByRole('link', { name: 'Culto da família' }).click();
    await expect(
      page.getByRole('heading', { name: `Só a data de ${br(NEXT_WEEK)}` }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar só esta' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Cancelar esta data' })
      .click();
    await expect(main(page)).toContainText(
      `A data de ${br(NEXT_WEEK)} foi cancelada.`,
    );
    await expect(
      page.getByRole('button', { name: 'Desfazer a mudança' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Voltar para a agenda' }).click();
    await expect(period(page)).toContainText('Cancelado · data alterada');
  });

  await test.step('A1.6 visões de mês e de ano', async () => {
    await page.getByRole('button', { name: 'Hoje' }).click();
    await page.getByRole('button', { name: 'Mês', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Mês' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      period(page)
        .getByRole('table')
        .getByRole('link', {
          name: /Culto da família/,
        })
        .first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Ano', exact: true }).click();
    await expect(period(page).getByRole('heading', { level: 2 })).toHaveText(
      TODAY.slice(0, 4),
    );
  });
});

test('A2 · Tesoureira da Sede: vê a agenda, mas não cadastra nem altera', async ({
  page,
}) => {
  await loginAs(page, run, 'TS');
  await visit(page, '/agenda');
  await expect(
    period(page).getByRole('link', { name: 'Culto da família' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Novo evento' })).toHaveCount(0);
  await period(page).getByRole('link', { name: 'Culto da família' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Culto da família' }),
  ).toBeVisible();
  await expect(main(page)).toContainText('Pr. Teste');
  await expect(page.getByRole('link', { name: 'Editar a série' })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: 'Excluir' })).toHaveCount(0);
});

test('A3 · Dirigente da Norte: só a Norte, e o mesmo nome de local em outra congregação não conflita', async ({
  page,
}) => {
  await loginAs(page, run, 'DN');
  await visit(page, '/agenda');
  await expect(period(page)).toContainText('Nenhum evento neste período.');

  await newEvent(page);
  const congregation = page.getByLabel('Congregação');
  await expect(congregation.locator('option')).toHaveText([
    'Escolha',
    'Congregação Norte',
  ]);
  await expect(congregation).not.toHaveValue('');
  await fillEvent(page, {
    title: 'Reunião de obreiros',
    start: '19:30',
    end: '21:00',
    location: 'Templo',
  });
  await page.getByLabel('Categoria').selectOption({ label: 'Reunião' });
  await page.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(main(page)).toContainText(
    '"Reunião de obreiros" foi salvo na agenda.',
  );
  await expect(period(page)).not.toContainText('Culto da família');
});

test('A4 · Secretário: exclui um evento', async ({ page }) => {
  await loginAs(page, run, 'SEC');
  await visit(page, '/agenda');
  await expect(
    period(page).getByRole('link', { name: 'Reunião de obreiros' }),
  ).toBeVisible();
  await period(page).getByRole('link', { name: 'Ensaio do coral' }).click();
  await page.getByRole('button', { name: 'Excluir' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Excluir' })
    .click();
  await expect(main(page)).toContainText(
    '"Ensaio do coral" foi excluído da agenda.',
  );
  await expect(
    period(page).getByRole('link', { name: 'Ensaio do coral' }),
  ).toHaveCount(0);
});
