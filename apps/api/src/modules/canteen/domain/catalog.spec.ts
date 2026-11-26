import { describe, expect, it } from 'vitest';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import {
  anyNegativeStock,
  Category,
  ProductPhoto,
  stockBalances,
} from './catalog.js';
import {
  aMovement,
  aProduct,
  aSupply,
  categoryId,
  congId,
  orgId,
  supplyId,
} from './testing/fixtures.js';

describe('cardápio e insumos', () => {
  it('produto: nome e preço em centavos inteiros (maior que zero); desativar e reativar', () => {
    expect(thrownBy(() => aProduct(1, 'X'))).toMatchObject({ field: 'name' });
    expect(thrownBy(() => aProduct(1, 'Pastel', 0))).toMatchObject({
      field: 'priceCents',
    });
    expect(thrownBy(() => aProduct(1, 'Pastel', 4.5))).toMatchObject({
      field: 'priceCents',
    });
    const pastel = aProduct(1, '  Pastel   de queijo ', 700);
    expect(pastel).toMatchObject({ name: 'Pastel de queijo', active: true });
    pastel.update({ name: 'Pastel', priceCents: 800, active: false });
    expect(pastel).toMatchObject({ priceCents: 800, active: false });
  });

  it('insumo: custo pode ser zero (doação); mínimo em milésimos, não negativo', () => {
    expect(aSupply(1, { minimumMilli: 0 }).minimumMilli).toBe(0);
    expect(thrownBy(() => aSupply(1, { minimumMilli: -1 }))).toMatchObject({
      field: 'minimumMilli',
    });
  });
});

describe('movimentos de estoque', () => {
  it('perda exige o motivo; quantidade maior que zero', () => {
    expect(
      thrownBy(() => aMovement(1, { reason: 'LOSS', note: '  ' })),
    ).toMatchObject({ field: 'note' });
    expect(thrownBy(() => aMovement(1, { quantityMilli: 0 }))).toMatchObject({
      field: 'quantityMilli',
    });
    expect(aMovement(1, { reason: 'LOSS', note: 'venceu' }).note).toBe(
      'venceu',
    );
  });

  it('saldo por insumo: compra soma, consumo e perda subtraem; detecta negativo', () => {
    const moves = [
      aMovement(1, { quantityMilli: 10_000 }),
      aMovement(2, { reason: 'CONSUMPTION', quantityMilli: 2_500 }),
      aMovement(3, { reason: 'LOSS', quantityMilli: 500, note: 'caiu' }),
      aMovement(4, { supply: 2, quantityMilli: 1_000 }),
    ];
    expect(stockBalances(moves)).toEqual(
      new Map([
        [supplyId(1), 7_000],
        [supplyId(2), 1_000],
      ]),
    );
    expect(anyNegativeStock(moves)).toBe(false);
    expect(
      anyNegativeStock([
        ...moves,
        aMovement(5, { reason: 'CONSUMPTION', quantityMilli: 7_001 }),
      ]),
    ).toBe(true);
  });
});

describe('categorias e fotos (ADR 0033)', () => {
  const category = (name: string, position = 0) =>
    Category.create({
      id: categoryId(1),
      organizationId: orgId(),
      congregationId: congId(1),
      name,
      position,
    });

  it('categoria: nome de 2 a 60 caracteres, sem espaços sobrando; renomear e mover', () => {
    expect(thrownBy(() => category('X'))).toMatchObject({ field: 'name' });
    const drinks = category('  Bebidas   geladas ');
    expect(drinks).toMatchObject({ name: 'Bebidas geladas', position: 0 });
    drinks.rename('Bebidas');
    drinks.moveTo(3);
    expect(drinks).toMatchObject({ name: 'Bebidas', position: 3 });
    expect(thrownBy(() => drinks.moveTo(-1))).toMatchObject({
      field: 'position',
    });
  });

  it('produto nasce sem categoria e sem foto; muda a categoria no update', () => {
    const juice = aProduct(1, 'Suco', 600);
    expect(juice).toMatchObject({ categoryId: null, photoId: null });
    juice.update({
      name: 'Suco',
      priceCents: 600,
      active: true,
      categoryId: categoryId(1),
    });
    expect(juice.categoryId).toBe(categoryId(1));
    juice.update({
      name: 'Suco',
      priceCents: 600,
      active: true,
      categoryId: null,
    });
    expect(juice.categoryId).toBeNull();
  });

  it('trocar a foto devolve a anterior, para ser apagada', () => {
    const juice = aProduct(1, 'Suco', 600);
    expect(juice.setPhoto('f1')).toBeNull();
    expect(juice.setPhoto('f2')).toBe('f1');
    expect(juice.setPhoto(null)).toBe('f2');
    expect(juice.photoId).toBeNull();
  });

  it('foto do produto: só JPEG, PNG ou WebP pelos bytes, até 2 MB', () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    expect(ProductPhoto.create(png).contentType).toBe('image/png');
    expect(
      thrownBy(() => ProductPhoto.create(new TextEncoder().encode('%PDF'))),
    ).toMatchObject({ field: 'photo' });
    const huge = new Uint8Array(2 * 1024 * 1024 + 1);
    huge.set(png);
    expect(thrownBy(() => ProductPhoto.create(huge))).toMatchObject({
      field: 'photo',
    });
  });
});
