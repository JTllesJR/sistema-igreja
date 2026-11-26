import { expect, test } from '@playwright/test';
import { loginAs, readRun, visit } from './support';

/*
 * Foto de perfil (ADR 0029), no celular. A Secretária escolhe uma foto em "Minha conta"; ela aparece no topo da página e no
 * menu. Depois remove, e voltam as iniciais. Termina sem foto: rodar de novo (pnpm demo) começa do mesmo jeito.
 */

// PNG de 1×1 pixel: é uma imagem de verdade (o navegador decodifica e recorta), do tamanho mínimo.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);

test('F1 · foto de perfil: escolhe em Minha conta, aparece no menu e se remove', async ({
  page,
}) => {
  const run = readRun();
  await loginAs(page, run, 'SEC');
  await visit(page, '/conta');
  const card = page.getByRole('region', { name: 'Sua foto' });
  const header = page.locator('main section').first();

  await test.step('F1.1 escolhe a foto (galeria ou câmera no celular)', async () => {
    await card.locator('input[type="file"]').setInputFiles({
      name: 'eu.png',
      mimeType: 'image/png',
      buffer: PIXEL,
    });
    // Antes de enviar, abre o modal para enquadrar: zoom e arrastar (a prévia usa a mesma conta do recorte).
    const modal = page.getByRole('dialog', { name: 'Ajustar a foto' });
    const preview = modal.getByRole('button', { name: /Prévia da foto/ });
    await expect(modal.getByTestId('foto-previa')).toBeVisible();
    // Pinça com dois dedos na própria imagem (no celular, não só pela barra): o zoom sobe e a barra acompanha.
    const zoom = modal.getByRole('slider', { name: 'Zoom' });
    await expect(zoom).toHaveValue('1');
    const box = (await preview.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const touch = (type: string, pointerId: number, x: number) =>
      preview.dispatchEvent(type, {
        pointerId,
        pointerType: 'touch',
        isPrimary: pointerId === 1,
        clientX: x,
        clientY: cy,
      });
    await touch('pointerdown', 1, cx - 20);
    await touch('pointerdown', 2, cx + 20);
    await touch('pointermove', 1, cx - 40);
    await touch('pointermove', 2, cx + 40);
    await touch('pointerup', 1, cx - 40);
    await touch('pointerup', 2, cx + 40);
    expect(Number(await zoom.inputValue())).toBeGreaterThan(1.5);
    await expect(modal.getByTestId('foto-circulo')).toBeVisible();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2);
    await page.mouse.up();
    await modal.getByRole('button', { name: 'Salvar a foto' }).click();
    await expect(modal).toBeHidden();
    await expect(card.getByRole('status')).toHaveText('Foto salva.');
    await expect(header.getByTestId('avatar-foto')).toBeVisible();
    await expect(card.getByText('Trocar a foto')).toBeVisible();
  });

  await test.step('F1.2 a foto aparece no menu', async () => {
    // No celular o menu abre por cima da página: a foto do topo de "Minha conta" e a do menu ficam as duas na tela.
    const photos = page.getByTestId('avatar-foto').filter({ visible: true });
    await expect(photos).toHaveCount(1);
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
    await expect(photos).toHaveCount(2);
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
  });

  await test.step('F1.3 remove: voltam as iniciais', async () => {
    await card.getByRole('button', { name: 'Remover a foto' }).click();
    await expect(card.getByRole('status')).toHaveText('Foto removida.');
    await expect(header.getByTestId('avatar-foto')).toHaveCount(0);
    await expect(card.getByText('Escolher uma foto')).toBeVisible();
  });
});
