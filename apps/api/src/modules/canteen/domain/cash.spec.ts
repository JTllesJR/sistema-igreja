import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import {
  assertPeriod,
  entryTotals,
  expectedCash,
  salesReport,
} from './cash.js';
import { CashEntryNotReversibleError, RegisterClosedError } from './errors.js';
import { Sale } from './sales.js';
import {
  aPayment,
  aSale,
  aSession,
  actor,
  anEntry,
  day,
  entryId,
  productId,
  saleId,
} from './testing/fixtures.js';

const closeIt = (session: ReturnType<typeof aSession>) =>
  session.close({
    at: new Date(),
    by: actor(),
    countedCents: 5000,
    expectedCents: 5000,
    note: '',
  });

describe('movimentos do caixa', () => {
  it('reforço soma na gaveta; sangria e despesa em dinheiro tiram; despesa em PIX não mexe na gaveta', () => {
    const s = aSession(1);
    expect(anEntry(1, s, { kind: 'SUPPLY' }).drawerCents).toBe(1000);
    expect(anEntry(2, s, { kind: 'WITHDRAWAL' }).drawerCents).toBe(-1000);
    expect(anEntry(3, s, { kind: 'EXPENSE' }).drawerCents).toBe(-1000);
    expect(anEntry(4, s, { kind: 'EXPENSE', method: 'PIX' }).drawerCents).toBe(
      0,
    );
  });

  it('reforço e sangria só em dinheiro; valor e motivo obrigatórios', () => {
    const s = aSession(1);
    expect(() => anEntry(1, s, { kind: 'WITHDRAWAL', method: 'PIX' })).toThrow(
      ValidationError,
    );
    expect(() => anEntry(1, s, { amountCents: 0 })).toThrow(ValidationError);
  });

  it('o estorno desfaz o efeito, uma vez só; estorno não se estorna', () => {
    const s = aSession(1);
    const withdrawal = anEntry(1, s, { kind: 'WITHDRAWAL' });
    const reversal = withdrawal.reverse({
      id: entryId(2),
      session: s,
      reason: 'contou errado',
      by: actor(),
      at: new Date(),
      alreadyReversed: false,
    });
    expect(reversal.reversesId).toBe(withdrawal.id);
    expect(reversal.description).toBe('Estorno: contou errado');
    expect(withdrawal.drawerCents + reversal.drawerCents).toBe(0);
    expect(entryTotals([withdrawal, reversal]).WITHDRAWAL).toBe(0);
    const again =
      (alreadyReversed: boolean, entry = withdrawal) =>
      () =>
        entry.reverse({
          id: entryId(3),
          session: s,
          reason: 'de novo',
          by: actor(),
          at: new Date(),
          alreadyReversed,
        });
    expect(again(true)).toThrow(CashEntryNotReversibleError);
    expect(again(false, reversal)).toThrow(CashEntryNotReversibleError);
  });

  it('caixa fechado não aceita movimento nem estorno', () => {
    const s = aSession(1);
    const entry = anEntry(1, s);
    closeIt(s);
    expect(() => anEntry(2, s)).toThrow(RegisterClosedError);
    expect(() =>
      entry.reverse({
        id: entryId(3),
        session: s,
        reason: 'tarde demais',
        by: actor(),
        at: new Date(),
        alreadyReversed: false,
      }),
    ).toThrow(RegisterClosedError);
  });
});

describe('fechamento', () => {
  it('grava esperado, contado e observação; fecha uma vez só', () => {
    const s = aSession(1);
    expect(s.isOpen).toBe(true);
    s.close({
      at: new Date('2026-11-01T23:30:00.000Z'),
      by: actor(),
      countedCents: 7200,
      expectedCents: 7300,
      note: '  faltou  troco ',
    });
    expect(s.isOpen).toBe(false);
    expect(s.closing).toMatchObject({
      countedCents: 7200,
      expectedCents: 7300,
      note: 'faltou troco',
    });
    expect(() => closeIt(s)).toThrow(RegisterClosedError);
  });

  it('contado negativo é recusado; observação vazia vira nula', () => {
    const s = aSession(1);
    expect(() =>
      s.close({
        at: new Date(),
        by: actor(),
        countedCents: -1,
        expectedCents: 0,
        note: '',
      }),
    ).toThrow(ValidationError);
    closeIt(s);
    expect(s.closing?.note).toBeNull();
  });
});

describe('expectedCash', () => {
  it('troco + vendas e recebimentos em dinheiro + reforço − sangria − despesa em dinheiro', () => {
    const s = aSession(1); // troco R$ 50,00
    const cancelled = aSale(9, s, { quantity: 10 });
    cancelled.cancel({ at: new Date(), by: actor(), reason: 'errada' });
    const expected = expectedCash({
      session: s,
      sales: [
        aSale(1, s, { quantity: 2 }), // R$ 10,00 em dinheiro
        aSale(2, s, { method: 'PIX' }), // não entra na gaveta
        aSale(3, s, { method: 'CREDIT' }), // fiado: não entra
        cancelled,
      ],
      payments: [
        aPayment(1, s, 300, { method: 'CASH' }),
        aPayment(2, s, 900, { method: 'PIX' }),
      ],
      entries: [
        anEntry(1, s, { kind: 'SUPPLY', amountCents: 2000 }),
        anEntry(2, s, { kind: 'WITHDRAWAL', amountCents: 3000 }),
        anEntry(3, s, { kind: 'EXPENSE', amountCents: 800 }),
        anEntry(4, s, { kind: 'EXPENSE', method: 'CARD', amountCents: 999 }),
      ],
    });
    expect(expected).toBe(5000 + 1000 + 300 + 2000 - 3000 - 800);
  });
});

describe('salesReport', () => {
  const s = aSession(1, '2026-11-01');
  const s2 = aSession(2, '2026-11-02');
  // 22h UTC = 19h em Brasília; 23h UTC = 20h.
  const at = (date: string, utcHour: number) =>
    new Date(`${date}T${String(utcHour).padStart(2, '0')}:00:00.000Z`);

  it('soma por forma, por dia e por produto, com a hora de mais venda em Brasília; canceladas à parte', () => {
    const mixed = Sale.create({
      id: saleId(10),
      session: s,
      items: [
        { productId: productId(1), quantity: 1, unitPriceCents: 500 },
        { productId: productId(2), quantity: 3, unitPriceCents: 400 },
      ],
      method: 'PIX',
      memberId: null,
      soldBy: actor(),
      soldAt: at('2026-11-01', 23),
    });
    const cancelled = aSale(11, s, { quantity: 4 });
    cancelled.cancel({ at: new Date(), by: actor(), reason: 'errada' });
    const report = salesReport([
      aSale(1, s, { quantity: 2, soldAt: at('2026-11-01', 22) }),
      aSale(2, s, { quantity: 1, soldAt: at('2026-11-01', 22) }),
      mixed,
      aSale(3, s2, { method: 'CREDIT', soldAt: at('2026-11-02', 23) }),
      cancelled,
    ]);

    expect(report.byMethod).toEqual({
      CASH: { count: 2, totalCents: 1500 },
      PIX: { count: 1, totalCents: 1700 },
      CARD: { count: 0, totalCents: 0 },
      CREDIT: { count: 1, totalCents: 500 },
    });
    expect(report.byDay).toEqual([
      { date: '2026-11-01', count: 3, totalCents: 3200 },
      { date: '2026-11-02', count: 1, totalCents: 500 },
    ]);
    expect(report.byProduct).toEqual([
      // Produto 1: 3 às 19h (Brasília), 1 às 20h, 1 às 20h do dia 2 → pico às 19h.
      { productId: productId(1), quantity: 5, totalCents: 2500, peakHour: 19 },
      { productId: productId(2), quantity: 3, totalCents: 1200, peakHour: 20 },
    ]);
    expect(report.cancelled).toEqual({ count: 1, totalCents: 2000 });
  });

  it('sem vendas: tudo zerado', () => {
    const report = salesReport([]);
    expect(report.byDay).toEqual([]);
    expect(report.byProduct).toEqual([]);
    expect(report.byMethod.CASH).toEqual({ count: 0, totalCents: 0 });
  });
});

describe('assertPeriod', () => {
  it('até 3 meses, com o fim depois do início', () => {
    expect(() =>
      assertPeriod(day('2026-08-04'), day('2026-11-04')),
    ).not.toThrow();
    expect(() => assertPeriod(day('2026-08-03'), day('2026-11-04'))).toThrow(
      ValidationError,
    );
    expect(() => assertPeriod(day('2026-11-04'), day('2026-11-03'))).toThrow(
      ValidationError,
    );
  });
});
