import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { AlreadyCancelledError, CreditRefusedError } from './errors.js';
import {
  CashSession,
  Sale,
  assertCreditAllowed,
  creditStatus,
  daysBetween,
} from './sales.js';
import {
  aPayment,
  aSale,
  aSession,
  actor,
  congId,
  day,
  orgId,
  productId,
  saleId,
  sessionId,
} from './testing/fixtures.js';

const open = (date: string, todayUtc: string) =>
  CashSession.open({
    id: sessionId(1),
    organizationId: orgId(),
    congregationId: congId(1),
    date: day(date),
    openingCents: 5000,
    openedBy: actor(),
    todayUtc: day(todayUtc),
  });

const cancelBy = { at: new Date(), by: actor(), reason: 'lançado errado' };

describe('daysBetween', () => {
  it('conta dias de calendário, inclusive virando o mês', () => {
    expect(daysBetween(day('2026-10-31'), day('2026-11-01'))).toBe(1);
    expect(daysBetween(day('2026-10-01'), day('2026-10-31'))).toBe(30);
    expect(daysBetween(day('2026-11-01'), day('2026-10-31'))).toBe(-1);
  });
});

describe('CashSession.open', () => {
  it('aceita hoje e ontem em UTC (às 22h no Brasil o UTC já é amanhã)', () => {
    expect(open('2026-11-03', '2026-11-03').date.value).toBe('2026-11-03');
    expect(open('2026-11-02', '2026-11-03').date.value).toBe('2026-11-02');
  });

  it('recusa amanhã e anteontem: a data do celular está errada', () => {
    expect(() => open('2026-11-04', '2026-11-03')).toThrow(ValidationError);
    expect(() => open('2026-11-01', '2026-11-03')).toThrow(ValidationError);
  });

  it('troco inicial pode ser zero, nunca negativo', () => {
    expect(() =>
      CashSession.open({
        id: sessionId(1),
        organizationId: orgId(),
        congregationId: congId(1),
        date: day('2026-11-03'),
        openingCents: -1,
        openedBy: actor(),
        todayUtc: day('2026-11-03'),
      }),
    ).toThrow(ValidationError);
  });
});

describe('Sale', () => {
  const session = aSession(1);

  it('soma o total pelos itens, com o preço gravado em cada um', () => {
    const sale = Sale.create({
      id: saleId(1),
      session,
      items: [
        { productId: productId(1), quantity: 2, unitPriceCents: 700 },
        { productId: productId(2), quantity: 1, unitPriceCents: 450 },
      ],
      method: 'PIX',
      memberId: null,
      soldBy: actor(),
      soldAt: new Date(),
    });
    expect(sale.totalCents).toBe(1850);
    expect(sale.date.value).toBe('2026-11-01');
    expect(sale.sessionId).toBe(session.id);
  });

  it('recusa venda vazia, produto repetido e quantidade fora de 1 a 99', () => {
    const make = (items: { n: number; quantity: number }[]) => () =>
      Sale.create({
        id: saleId(1),
        session,
        items: items.map((i) => ({
          productId: productId(i.n),
          quantity: i.quantity,
          unitPriceCents: 500,
        })),
        method: 'CASH',
        memberId: null,
        soldBy: actor(),
        soldAt: new Date(),
      });
    expect(make([])).toThrow(ValidationError);
    expect(
      make([
        { n: 1, quantity: 1 },
        { n: 1, quantity: 2 },
      ]),
    ).toThrow(ValidationError);
    expect(make([{ n: 1, quantity: 0 }])).toThrow(ValidationError);
    expect(make([{ n: 1, quantity: 100 }])).toThrow(ValidationError);
    expect(make([{ n: 1, quantity: 99 }])).not.toThrow();
  });

  it('fiado exige o membro; à vista não leva membro', () => {
    const make = (method: 'CREDIT' | 'CASH', memberId: string | null) => () =>
      Sale.create({
        id: saleId(1),
        session,
        items: [{ productId: productId(1), quantity: 1, unitPriceCents: 500 }],
        method,
        memberId,
        soldBy: actor(),
        soldAt: new Date(),
      });
    expect(make('CREDIT', null)).toThrow(ValidationError);
    expect(make('CASH', 'algum-membro')).toThrow(ValidationError);
  });

  it('cancela uma vez só, com motivo', () => {
    const sale = aSale(1, session);
    expect(() => sale.cancel({ ...cancelBy, reason: ' ' })).toThrow(
      ValidationError,
    );
    expect(sale.valid).toBe(true);
    sale.cancel(cancelBy);
    expect(sale.valid).toBe(false);
    expect(sale.cancellation?.reason).toBe('lançado errado');
    expect(() => sale.cancel(cancelBy)).toThrow(AlreadyCancelledError);
  });
});

describe('creditStatus', () => {
  const oct1 = aSession(1, '2026-10-01');
  const oct20 = aSession(2, '2026-10-20');
  const nov1 = aSession(3, '2026-11-01');

  it('sem nada: sem dívida', () => {
    expect(creditStatus([], [])).toEqual({
      debtCents: 0,
      oldestOpenDate: null,
    });
  });

  it('dívida = fiados válidos − recebimentos válidos; à vista e cancelados não contam', () => {
    const cancelled = aSale(4, nov1, { method: 'CREDIT', quantity: 10 });
    cancelled.cancel(cancelBy);
    const refunded = aPayment(2, nov1, 9999);
    refunded.cancel(cancelBy);
    const status = creditStatus(
      [
        aSale(1, oct1, { method: 'CREDIT', quantity: 2 }),
        aSale(2, oct20, { method: 'CREDIT', quantity: 1 }),
        aSale(3, nov1, { method: 'CASH', quantity: 5 }),
        cancelled,
      ],
      [aPayment(1, nov1, 400), refunded],
    );
    expect(status.debtCents).toBe(1500 - 400);
  });

  it('o recebido quita do mais antigo para o mais novo, em qualquer ordem de chegada', () => {
    const sales = [
      aSale(2, oct20, { method: 'CREDIT', quantity: 1 }),
      aSale(1, oct1, { method: 'CREDIT', quantity: 2 }),
    ];
    // R$ 9,99 não quita os R$ 10,00 de 01/10: a mais antiga em aberto continua sendo 01/10.
    expect(
      creditStatus(sales, [aPayment(1, nov1, 999)]).oldestOpenDate?.value,
    ).toBe('2026-10-01');
    // R$ 10,00 quita 01/10 inteira: a mais antiga em aberto passa a ser 20/10.
    expect(
      creditStatus(sales, [aPayment(1, nov1, 1000)]).oldestOpenDate?.value,
    ).toBe('2026-10-20');
    expect(creditStatus(sales, [aPayment(1, nov1, 1500)])).toEqual({
      debtCents: 0,
      oldestOpenDate: null,
    });
  });

  it('no mesmo dia, desempata pela hora da venda', () => {
    const early = aSale(1, nov1, {
      method: 'CREDIT',
      soldAt: new Date('2026-11-01T20:00:00.000Z'),
    });
    const late = aSale(2, nov1, {
      method: 'CREDIT',
      quantity: 3,
      soldAt: new Date('2026-11-01T23:00:00.000Z'),
    });
    // Recebidos R$ 5,00: quitam a das 20h (R$ 5,00), sobra a das 23h.
    const status = creditStatus([late, early], [aPayment(1, nov1, 500)]);
    expect(status).toEqual({
      debtCents: 1500,
      oldestOpenDate: day('2026-11-01'),
    });
  });
});

describe('assertCreditAllowed', () => {
  const owing = (debtCents: number, since: string | null) => ({
    debtCents,
    oldestOpenDate: since === null ? null : day(since),
  });
  const check =
    (
      status: ReturnType<typeof owing>,
      limitCents: number | null,
      totalCents = 500,
      date = '2026-11-01',
    ) =>
    () =>
      assertCreditAllowed({ status, limitCents, totalCents, date: day(date) });

  it('libera quem não deve, ou deve há 30 dias ou menos', () => {
    expect(check(owing(0, null), null)).not.toThrow();
    expect(check(owing(1000, '2026-10-02'), null)).not.toThrow();
  });

  it('recusa dívida em aberto há MAIS de 30 dias, dizendo quanto e desde quando', () => {
    expect(check(owing(1000, '2026-10-01'), null)).toThrow(CreditRefusedError);
    expect(check(owing(1000, '2026-10-01'), null)).toThrow(
      /R\$ 10,00 em aberto desde 01\/10\/2026/,
    );
  });

  it('o limite conta a dívida mais a venda nova; igual ao limite passa', () => {
    expect(check(owing(9500, '2026-10-20'), 10_000, 500)).not.toThrow();
    expect(check(owing(9500, '2026-10-20'), 10_000, 501)).toThrow(
      /limite de R\$ 100,00/,
    );
  });

  it('limite zero desliga o fiado; sem limite (null) só vale a regra do mês', () => {
    expect(check(owing(0, null), 0)).toThrow(/desligado/);
    expect(check(owing(1_000_000, '2026-10-20'), null)).not.toThrow();
  });
});
