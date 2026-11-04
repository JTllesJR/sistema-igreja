import { describe, expect, it } from 'vitest';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import { anyNegativeStock, stockBalances } from './catalog.js';
import { aMovement, aProduct, aSupply, supplyId } from './testing/fixtures.js';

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
