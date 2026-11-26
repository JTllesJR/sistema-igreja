import { expect, test } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/node';
import { loginAs, readRun, visit } from './support';

/*
 * Importação de membros por planilha (ADR 0031). A Secretária (igreja toda) baixa o modelo, envia uma planilha com um
 * erro (vê o erro na linha e nada é gravado), envia a corrigida e importa; reenviar a mesma é recusado como duplicado.
 * Os nomes levam um sufixo da execução: rodar de novo (pnpm demo) não esbarra nos membros da execução anterior.
 */

const HEADERS = ['Nome completo*', 'Telefone', 'Cargo', 'Data de nascimento'];
const suffix = Date.now().toString(36);
const ana = `Ana Planilha ${suffix}`;
const caio = `Caio Planilha ${suffix}`;

async function sheet(rows: string[][]) {
  const buffer = await writeXlsxFile([HEADERS, ...rows]).toBuffer();
  return {
    name: 'membros.xlsx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer,
  };
}

test('I1 · Secretário: modelo, prévia com erro por linha e importação tudo ou nada', async ({
  page,
}) => {
  const run = readRun();
  await loginAs(page, run, 'SEC');
  const file = page.getByLabel('Planilha preenchida (.xlsx)');
  const preview = page.getByRole('table', { name: 'Prévia da importação' });

  await test.step('I1.1 da lista para a importação, e baixa a planilha modelo', async () => {
    await visit(page, '/membros');
    await page.getByRole('link', { name: 'Importar planilha' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Importar membros' }),
    ).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar planilha modelo' }).click();
    expect((await download).suggestedFilename()).toBe(
      'modelo-importacao-membros.xlsx',
    );
  });

  await test.step('I1.2 planilha com telefone errado: erro na linha 3 e nada para importar', async () => {
    await expect(file).toBeDisabled();
    await page
      .getByLabel('Congregação')
      .selectOption({ label: 'Congregação Norte' });
    await file.setInputFiles(
      await sheet([
        [ana, '(81) 99999-8888', 'Diaconisa', '10/05/1990'],
        [caio, '123', '', ''],
      ]),
    );
    await expect(preview).toContainText(ana);
    await expect(preview.getByRole('row').nth(2)).toContainText('Telefone:');
    // O resumo é anunciado a leitores de tela (região de status).
    await expect(page.getByRole('status')).toContainText('1 com erro');
    await expect(
      page.getByRole('button', { name: /^Importar \d/ }),
    ).toHaveCount(0);
  });

  await test.step('I1.3 planilha corrigida: importa os dois', async () => {
    await file.setInputFiles(
      await sheet([
        [ana, '(81) 99999-8888', 'Diaconisa', '10/05/1990'],
        [caio, '(81) 98888-7777', '', ''],
      ]),
    );
    await expect(page.getByRole('status')).toContainText('0 com erro');
    await page.getByRole('button', { name: 'Importar 2 membros' }).click();
    await expect(page.getByRole('status')).toContainText(
      '2 membros importados.',
    );
  });

  await test.step('I1.4 os importados aparecem na lista', async () => {
    await page.getByRole('link', { name: 'Ver a lista de membros' }).click();
    await page.getByLabel('Buscar pelo nome').fill(`Planilha ${suffix}`);
    const list = page.getByRole('list', { name: 'Lista de membros' });
    await expect(list).toContainText(ana);
    await expect(list).toContainText(caio);
  });

  await test.step('I1.5 reenviar a mesma planilha: duplicados recusados', async () => {
    await visit(page, '/membros/importar');
    await page
      .getByLabel('Congregação')
      .selectOption({ label: 'Congregação Norte' });
    await file.setInputFiles(
      await sheet([[ana, '(81) 99999-8888', 'Diaconisa', '10/05/1990']]),
    );
    await expect(preview).toContainText('Já existe um membro');
  });
});
