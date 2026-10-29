import { describe, expect, it } from 'vitest';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import { statement } from './cash.js';
import { NotReversibleError } from './errors.js';
import {
  aCashEntry,
  aLesson,
  actorId,
  cashEntryId,
  classId,
  day,
} from './testing/fixtures.js';

const reverse = (
  entry: ReturnType<typeof aCashEntry>,
  n: number,
  date: string,
  alreadyReversed = false,
) =>
  entry.reverse({
    id: cashEntryId(n),
    date: day(date),
    reason: 'lançado em dobro',
    by: actorId,
    alreadyReversed,
  });

describe('CashEntry (caixa da EBD)', () => {
  it('valor em centavos inteiros e descrição obrigatória', () => {
    expect(thrownBy(() => aCashEntry(1, { amountCents: 0 }))).toMatchObject({
      field: 'amountCents',
    });
    expect(thrownBy(() => aCashEntry(1, { amountCents: 10.5 }))).toMatchObject({
      field: 'amountCents',
    });
    expect(thrownBy(() => aCashEntry(1, { description: ' ' }))).toMatchObject({
      field: 'description',
    });
  });

  it('o estorno é um lançamento novo, de sentido contrário, que aponta para o original', () => {
    const expense = aCashEntry(1, { direction: 'OUT', amountCents: 2500 });
    expect(reverse(expense, 2, '2026-10-05')).toMatchObject({
      direction: 'IN',
      amountCents: 2500,
      reversesId: expense.id,
      description: 'Estorno: lançado em dobro',
    });
  });

  it('não se estorna duas vezes, nem um estorno, nem com data anterior', () => {
    const expense = aCashEntry(1, { direction: 'OUT', amountCents: 2500 });
    expect(
      thrownBy(() => reverse(expense, 3, '2026-10-05', true)),
    ).toBeInstanceOf(NotReversibleError);
    const reversal = reverse(expense, 2, '2026-10-05');
    expect(thrownBy(() => reverse(reversal, 4, '2026-10-06'))).toBeInstanceOf(
      NotReversibleError,
    );
    expect(thrownBy(() => reverse(expense, 5, '2026-10-03'))).toMatchObject({
      field: 'date',
    });
  });
});

describe('extrato do caixa', () => {
  const lessonWith = (n: number, date: string, cents: number) => {
    const l = aLesson(n, date);
    l.record(
      classId(1),
      { presentStudentIds: [], visitors: 1, offeringCents: cents },
      new Set(),
    );
    return l;
  };

  it('soma avulsos e ofertas dos domingos FECHADOS, por data, com saldo corrente; domingo aberto não entra', () => {
    const closed = lessonWith(1, '2026-10-04', 1500);
    closed.close(actorId, new Date());
    const open = lessonWith(2, '2026-10-11', 9999);

    const lines = statement(
      [
        aCashEntry(1, { date: '2026-10-04', amountCents: 500 }),
        aCashEntry(2, {
          date: '2026-10-06',
          direction: 'OUT',
          amountCents: 1200,
          description: 'Giz e papel',
        }),
      ],
      [closed, open],
    );
    expect(
      lines.map((l) => [l.date, l.kind, l.signedCents, l.balanceCents]),
    ).toEqual([
      ['2026-10-04', 'OFFERING', 1500, 1500],
      ['2026-10-04', 'INCOME', 500, 2000],
      ['2026-10-06', 'EXPENSE', -1200, 800],
    ]);
    expect(lines[0]?.entryId).toBeNull();
  });

  it('marca o lançamento que já tem estorno', () => {
    const entry = aCashEntry(1, { amountCents: 500 });
    const lines = statement([entry, reverse(entry, 2, '2026-10-05')], []);
    expect(lines.map((l) => [l.kind, l.reversed, l.balanceCents])).toEqual([
      ['INCOME', true, 500],
      ['REVERSAL', false, 0],
    ]);
  });
});
