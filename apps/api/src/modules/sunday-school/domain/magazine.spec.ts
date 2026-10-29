import { describe, expect, it } from 'vitest';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import { anyNegative, magazineStock } from './magazine.js';
import { aMovement, classId } from './testing/fixtures.js';

describe('revistas', () => {
  it('trimestre no formato 2026-T4; entrega exige classe e chegada não tem classe', () => {
    expect(thrownBy(() => aMovement(1, { quarter: '2026-4' }))).toMatchObject({
      field: 'quarter',
    });
    expect(thrownBy(() => aMovement(1, { kind: 'DISTRIBUTED' }))).toMatchObject(
      { field: 'classId' },
    );
    expect(thrownBy(() => aMovement(1, { classId: classId(1) }))).toMatchObject(
      { field: 'classId' },
    );
    expect(thrownBy(() => aMovement(1, { quantity: 0 }))).toMatchObject({
      field: 'quantity',
    });
  });

  it('estoque por título (sem caixa nem acento); detecta saldo negativo', () => {
    const moves = [
      aMovement(1, { quantity: 20 }),
      aMovement(2, { title: 'LICOES BIBLICAS ADULTOS', quantity: 5 }),
      aMovement(3, { kind: 'DISTRIBUTED', classId: classId(1), quantity: 18 }),
      aMovement(4, { title: 'Jovens', quantity: 10 }),
    ];
    expect(magazineStock(moves)).toEqual([
      { title: 'Jovens', received: 10, distributed: 0, balance: 10 },
      {
        title: 'Lições Bíblicas Adultos',
        received: 25,
        distributed: 18,
        balance: 7,
      },
    ]);
    expect(anyNegative(moves)).toBe(false);
    expect(
      anyNegative([
        ...moves,
        aMovement(5, { kind: 'DISTRIBUTED', classId: classId(1), quantity: 8 }),
      ]),
    ).toBe(true);
  });
});
