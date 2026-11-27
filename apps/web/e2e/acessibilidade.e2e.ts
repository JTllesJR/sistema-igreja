import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { loginAs, readRun, type RunData, visit } from './support';

/*
 * Fatia 6: auditoria automática de acessibilidade (ADR 0022, adendo). Roda depois de todas as fatias, com dados de verdade
 * nas telas, e confere em cada uma:
 *  - as regras WCAG 2.2 nível A e AA que o axe-core mede (contraste, rótulos, papéis ARIA, nomes de botões e links...);
 *  - reflow (WCAG 1.4.10): a 320 px de largura (o mesmo que zoom de 400% num monitor comum) nada pede rolagem lateral.
 * O axe acha só o que dá para medir (de 30% a 50% dos problemas); teclado, ordem de leitura e clareza dos textos seguem com
 * os testes de foco das fatias e com a conferência humana. Junta tudo antes de falhar: uma execução lista todos os problemas.
 */
test.describe.configure({ mode: 'serial' });

let run: RunData;
test.beforeAll(() => {
  run = readRun();
});

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Uma linha por problema: regra, gravidade, o que diz e onde está. */
async function audit(page: Page, where: string) {
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  // Espera os "Carregando…" sumirem: auditar o esqueleto não diria nada da tela de verdade.
  await expect(page.getByText(/^Carregando/)).toHaveCount(0);
  // Espera as animações de entrada (ADR 0032) acabarem: no meio de um esmaecimento a cor ainda está misturada com o fundo
  // e o axe mediria um contraste que ninguém vê parado. O que conta é a tela em repouso.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG)
    .analyze();
  const problems = violations.map(
    (v) =>
      `[${v.impact}] ${v.id}: ${v.help} -> ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(' | ')}`,
  );
  expect.soft(problems, `acessibilidade em ${where}`).toEqual([]);
}

async function reflow(page: Page, where: string) {
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect.soft(fits, `${where} pede rolagem lateral a 320 px`).toBe(true);
}

/** Abre cada rota, audita no computador e confere o reflow a 320 px. */
async function sweep(page: Page, paths: string[]) {
  for (const path of paths) {
    await test.step(path, async () => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await visit(page, path);
      await audit(page, path);
      await page.setViewportSize({ width: 320, height: 640 });
      await reflow(page, path);
    });
  }
}

test('X1 · páginas públicas', async ({ page }) => {
  await sweep(page, ['/entrar', '/andamento']);
});

test('X2 · Administrador: todas as telas', async ({ page }) => {
  // Mais de 20 telas, cada uma auditada em dois tamanhos: bem mais que o limite padrão de um teste.
  test.setTimeout(900_000);
  await loginAs(page, run, 'ADM');
  await sweep(page, [
    '/',
    '/financeiro',
    '/financeiro/aprovacoes',
    '/financeiro/lancamentos',
    '/financeiro/lancamentos/entrada',
    '/financeiro/lancamentos/saida',
    '/financeiro/lancamentos/repasse',
    '/financeiro/contas',
    '/financeiro/contribuicoes',
    `/financeiro/contribuicoes/${run.members.ana}`,
    '/membros',
    '/membros/novo',
    '/membros/importar',
    '/agenda',
    '/agenda/novo',
    '/ebd',
    '/ebd/cargos',
    '/ebd/domingos/2026-01-04',
    '/ebd/caixa',
    '/ebd/revistas',
    '/cantina',
    '/cantina/cardapio',
    '/cantina/estoque',
    '/cantina/caixa',
    '/cantina/vender',
    '/cantina/pedidos',
    '/cantina/clientes',
    '/cantina/fiado',
    '/cantina/caixas',
    '/cantina/relatorios',
    `/membros/${run.members.ana}`,
    `/membros/${run.members.ana}/editar`,
    '/congregacoes',
    '/congregacoes/nova',
    '/usuarios',
    '/usuarios/novo',
    '/papeis',
    '/papeis/novo',
    '/auditoria',
    '/conta',
    '/uma-rota-que-nao-existe',
  ]);

  await test.step('papel padrão (só leitura)', async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, '/papeis');
    await page
      .getByRole('list', { name: 'Papéis' })
      .getByRole('link')
      .filter({ hasText: 'Tesoureiro' })
      .click();
    await audit(page, 'papel padrão');
  });

  await test.step('diálogo de confirmação aberto', async () => {
    await visit(page, '/financeiro/contas');
    await page
      .getByRole('region', { name: 'Contas', exact: true })
      .getByRole('button', { name: 'Renomear' })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(WCAG)
      .include('dialog')
      .analyze();
    expect
      .soft(
        violations.map((v) => `${v.id}: ${v.help}`),
        'acessibilidade do diálogo',
      )
      .toEqual([]);
  });
});

test('X3 · outros papéis: o que só eles veem', async ({ page }) => {
  await test.step('Tesoureiro (formulários de lançamento com contas)', async () => {
    await loginAs(page, run, 'TS');
    await sweep(page, ['/', '/financeiro/lancamentos', '/financeiro/contas']);
  });
  await test.step('Secretário (início só com membros)', async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Sair' }).click();
    await loginAs(page, run, 'SEC');
    await sweep(page, ['/', '/membros', '/agenda', '/agenda/novo']);
  });
});
