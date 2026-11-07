import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import {
  CanteenAccessDeniedError,
  CashEntryNotReversibleError,
  RegisterClosedError,
} from '../domain/errors.js';
import { aProduct, congId, memberId } from '../domain/testing/fixtures.js';
import {
  type Bed,
  access,
  bed,
  cantina,
  context,
  credit,
  openOn,
  pastel,
} from './testing/canteen-test-bed.js';

/** Quem só vende na Sede: sem cuidar da Cantina (não lança despesa nem fecha). */
const seller = access([congId(1)], { manage: [] });
/** O Tesoureiro: só o histórico do caixa, sem ler a Cantina (nem nomes, nem quem deve). */
const treasurer = access([], { manage: [], sell: [], cash: [congId(1)] });

const record = (
  b: Bed,
  sessionId: string,
  kind: 'SUPPLY' | 'WITHDRAWAL' | 'EXPENSE',
  amountCents: number,
  method: 'CASH' | 'PIX' | 'CARD' = 'CASH',
  who = cantina,
) =>
  b.record.execute(context, who, {
    sessionId,
    kind,
    method,
    amountCents,
    description: kind === 'EXPENSE' ? 'gelo e gás' : 'troco da tesouraria',
  });

const view = (b: Bed, date = '2026-11-01') =>
  b.register.execute(context, cantina, { congregationId: congId(1), date });

const sellCash = (b: Bed, sessionId: string, quantity = 1) =>
  b.sell.execute(context, cantina, {
    sessionId,
    items: pastel(quantity),
    method: 'CASH',
    memberId: null,
  });

describe('movimentos do caixa', () => {
  it('reforço e sangria são de quem vende; despesa, só de quem cuida da Cantina', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    await record(b, sessionId, 'SUPPLY', 2000, 'CASH', seller);
    await record(b, sessionId, 'WITHDRAWAL', 1000, 'CASH', seller);
    expect(
      await rejectionOf(() =>
        record(b, sessionId, 'EXPENSE', 500, 'CASH', seller),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
    await record(b, sessionId, 'EXPENSE', 500);
    expect(b.audit.entries.at(-1)).toMatchObject({
      action: 'canteen.cash_entry_recorded',
      metadata: { kind: 'EXPENSE', method: 'CASH', amountCents: 500 },
    });
  });

  it('a gaveta soma troco, vendas em dinheiro e reforço; tira sangria e despesa em dinheiro (não a de PIX)', async () => {
    const b = await bed();
    const sessionId = await openOn(b); // troco R$ 50,00
    await sellCash(b, sessionId, 2); // + R$ 14,00
    await record(b, sessionId, 'SUPPLY', 2000);
    await record(b, sessionId, 'WITHDRAWAL', 3000);
    await record(b, sessionId, 'EXPENSE', 800);
    await record(b, sessionId, 'EXPENSE', 999, 'PIX');
    const { totals, entries } = await view(b);
    expect(totals.cashInDrawerCents).toBe(5000 + 1400 + 2000 - 3000 - 800);
    expect(totals.entriesCents).toEqual({
      SUPPLY: 2000,
      WITHDRAWAL: 3000,
      EXPENSE: 800 + 999,
    });
    expect(entries.map((e) => [e.kind, e.method, e.amountCents])).toEqual([
      ['SUPPLY', 'CASH', 2000],
      ['WITHDRAWAL', 'CASH', 3000],
      ['EXPENSE', 'CASH', 800],
      ['EXPENSE', 'PIX', 999],
    ]);
  });

  it('o estorno desfaz no mesmo caixa, uma vez só, e aparece marcado', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    const withdrawal = await record(b, sessionId, 'WITHDRAWAL', 3000);
    const reverse = () =>
      b.reverse.execute(context, cantina, {
        id: withdrawal.id,
        reason: 'contou errado',
      });
    await reverse();
    expect(await rejectionOf(reverse)).toBeInstanceOf(
      CashEntryNotReversibleError,
    );
    const { totals, entries } = await view(b);
    expect(totals.cashInDrawerCents).toBe(5000);
    expect(entries[0]).toMatchObject({ id: withdrawal.id, reversed: true });
    expect(entries[1]).toMatchObject({
      reversesId: withdrawal.id,
      description: 'Estorno: contou errado',
    });
  });
});

describe('fechamento', () => {
  it('grava o esperado, o contado e a diferença; a trilha leva só os valores', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    await sellCash(b, sessionId, 2);
    await record(b, sessionId, 'WITHDRAWAL', 1000);
    const closing = await b.close.execute(context, cantina, {
      sessionId,
      countedCents: 5300,
      note: 'faltou uma moeda',
    });
    expect(closing).toMatchObject({
      expectedCents: 5000 + 1400 - 1000,
      countedCents: 5300,
      differenceCents: -100,
      note: 'faltou uma moeda',
    });
    expect((await view(b)).session?.closing?.differenceCents).toBe(-100);
    expect(b.audit.entries.at(-1)).toMatchObject({
      action: 'canteen.register_closed',
      metadata: { expectedCents: 5400, countedCents: 5300 },
    });
  });

  it('fechar é de quem cuida da Cantina, e uma vez só', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    const close =
      (who = cantina) =>
      () =>
        b.close.execute(context, who, {
          sessionId,
          countedCents: 5000,
          note: '',
        });
    expect(await rejectionOf(close(seller))).toBeInstanceOf(
      CanteenAccessDeniedError,
    );
    await close()();
    expect(await rejectionOf(close())).toBeInstanceOf(RegisterClosedError);
  });

  it('fechado, o caixa não aceita venda, cancelamento, recebimento nem movimento', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    const sale = await sellCash(b, sessionId);
    await credit(b, sessionId, 1, 2);
    const paid = await b.receive.execute(context, cantina, {
      sessionId,
      memberId: memberId(1),
      amountCents: 700,
      method: 'PIX',
    });
    const entry = await record(b, sessionId, 'SUPPLY', 1000);
    await b.close.execute(context, cantina, {
      sessionId,
      countedCents: 7700,
      note: '',
    });

    const attempts: (() => Promise<unknown>)[] = [
      () => sellCash(b, sessionId),
      () => credit(b, sessionId),
      () =>
        b.cancelSale.execute(context, cantina, {
          id: sale.id,
          reason: 'tarde demais',
        }),
      () =>
        b.receive.execute(context, cantina, {
          sessionId,
          memberId: memberId(1),
          amountCents: 100,
          method: 'PIX',
        }),
      () =>
        b.cancelPayment.execute(context, cantina, {
          id: paid.id,
          reason: 'tarde demais',
        }),
      () => record(b, sessionId, 'WITHDRAWAL', 100),
      () =>
        b.reverse.execute(context, cantina, {
          id: entry.id,
          reason: 'tarde demais',
        }),
    ];
    for (const attempt of attempts) {
      expect(await rejectionOf(attempt)).toBeInstanceOf(RegisterClosedError);
    }
  });
});

describe('histórico dos caixas (o Tesoureiro)', () => {
  it('totais e fechamento de cada dia, do mais recente ao mais antigo, sem nenhum nome de membro', async () => {
    const b = await bed();
    b.clock.advance(-86_400_000);
    const oct31 = await openOn(b, '2026-10-31');
    await sellCash(b, oct31, 3);
    await b.close.execute(context, cantina, {
      sessionId: oct31,
      countedCents: 7100,
      note: '',
    });
    b.clock.advance(86_400_000);
    const nov1 = await openOn(b, '2026-11-01');
    await credit(b, nov1, 1, 2);

    const history = await b.registers.execute(context, treasurer, {
      congregationId: congId(1),
      from: '2026-10-01',
      to: '2026-11-30',
    });
    expect(
      history.map((h) => [h.date, h.closing?.differenceCents ?? null]),
    ).toEqual([
      ['2026-11-01', null],
      ['2026-10-31', 0],
    ]);
    expect(history[0]?.totals.salesCents.CREDIT).toBe(1400);
    expect(JSON.stringify(history)).not.toContain('Ana');
    expect(JSON.stringify(history)).not.toContain(memberId(1));
  });

  it('só quem tem a consulta do caixa; período de até 3 meses', async () => {
    const b = await bed();
    const query = (from: string) => ({
      congregationId: congId(1),
      from,
      to: '2026-11-30',
    });
    expect(
      await rejectionOf(() =>
        b.registers.execute(
          context,
          access([congId(1)], { cash: [] }),
          query('2026-11-01'),
        ),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
    expect(
      await rejectionOf(() =>
        b.registers.execute(context, treasurer, query('2026-08-01')),
      ),
    ).toBeInstanceOf(ValidationError);
  });
});

describe('relatório de vendas', () => {
  it('por forma, por dia e por produto (com o nome e a hora de pico); quem só vê o caixa não lê', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    await b.sell.execute(context, cantina, {
      sessionId,
      items: [
        { productId: aProduct(1).id, quantity: 2 },
        { productId: aProduct(2).id, quantity: 1 },
      ],
      method: 'PIX',
      memberId: null,
    });
    await sellCash(b, sessionId);

    const report = await b.report.execute(context, cantina, {
      congregationId: congId(1),
      from: '2026-11-01',
      to: '2026-11-01',
    });
    expect(report.byMethod.PIX).toEqual({ count: 1, totalCents: 1900 });
    expect(report.byDay).toEqual([
      { date: '2026-11-01', count: 2, totalCents: 2600 },
    ]);
    // O relógio do teste marca 02h30 UTC = 23h30 em Brasília.
    expect(report.byProduct).toEqual([
      {
        productId: aProduct(1).id,
        name: 'Pastel',
        quantity: 3,
        totalCents: 2100,
        peakHour: 23,
      },
      {
        productId: aProduct(2).id,
        name: 'Refri',
        quantity: 1,
        totalCents: 500,
        peakHour: 23,
      },
    ]);
    expect(
      await rejectionOf(() =>
        b.report.execute(context, treasurer, {
          congregationId: congId(1),
          from: '2026-11-01',
          to: '2026-11-01',
        }),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
  });
});
