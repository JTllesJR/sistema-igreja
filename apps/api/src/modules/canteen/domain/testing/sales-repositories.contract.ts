import { beforeEach, describe, expect, it } from 'vitest';
import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type {
  CashEntryRepository,
  CashSessionRepository,
  CreditLimitRepository,
  CreditPaymentRepository,
  OrderRepository,
  SaleRepository,
} from '../canteen.repositories.js';
import {
  AlreadyCancelledError,
  CashEntryNotReversibleError,
  RegisterClosedError,
  CashSessionAlreadyOpenError,
  CreditPaymentNotFoundError,
  OrderAlreadyReceivedError,
  SaleNotFoundError,
} from '../errors.js';
import { Sale } from '../sales.js';
import {
  anEntry,
  entryId,
  aPayment,
  aSale,
  aSession,
  anOrder,
  customerId,
  actor,
  congId,
  day,
  memberId,
  orderId,
  orgId,
  paymentId,
  productId,
  saleId,
  sessionId,
} from './fixtures.js';

export interface SalesRepositories {
  sessions: CashSessionRepository;
  sales: SaleRepository;
  payments: CreditPaymentRepository;
  limits: CreditLimitRepository;
  entries: CashEntryRepository;
  orders: OrderRepository;
}

const cancelBy = {
  at: new Date('2026-11-01T23:00:00.000Z'),
  by: actor(2),
  reason: 'lançado errado',
};

/**
 * Contrato do caixa, das vendas e do fiado (ADR 0027, item 9), para o fake e o PostgreSQL. Requisitos do ambiente: os
 * mesmos de `describeCanteenRepositoriesContract`, mais os membros `memberId(1)` e `memberId(2)` da igreja 1 e o produto
 * `productId(1)` e `productId(2)` da congregação 1 (o banco exige as chaves estrangeiras). `make` devolve repositórios VAZIOS.
 */
export function describeSalesRepositoriesContract(
  label: string,
  make: () => SalesRepositories | Promise<SalesRepositories>,
): void {
  describe(`Caixa e fiado da Cantina (${label})`, () => {
    let repos: SalesRepositories;

    beforeEach(async () => {
      repos = await make();
    });

    it('pedido: número sequencial por congregação; acha só na igreja; aberto sem venda', async () => {
      await repos.orders.add(anOrder(1));
      await repos.orders.add(anOrder(2));
      await repos.orders.add(anOrder(3, { congregation: 2 }));
      const found = await repos.orders.findById(orgId(1), orderId(2));
      expect(found?.order).toMatchObject({
        number: 2,
        status: 'OPEN',
        version: 0,
      });
      expect(found?.activeSaleId).toBeNull();
      expect(
        (await repos.orders.findById(orgId(1), orderId(3)))?.order.number,
      ).toBe(1);
      expect(await repos.orders.findById(orgId(2), orderId(1))).toBeNull();
      expect(await repos.orders.hasCustomer(orgId(1), customerId(1))).toBe(
        false,
      );
    });

    it('pedido: muda itens e comprador com versão; versão velha é conflito', async () => {
      await repos.orders.add(anOrder(1));
      const first = (await repos.orders.findById(orgId(1), orderId(1)))!.order;
      const stale = (await repos.orders.findById(orgId(1), orderId(1)))!.order;
      first.changeItems([
        { productId: productId(2), quantity: 3, unitPriceCents: 250 },
      ]);
      first.changeBuyer({ kind: 'member', memberId: memberId(1) });
      await repos.orders.save(first);
      const saved = (await repos.orders.findById(orgId(1), orderId(1)))!.order;
      expect(saved).toMatchObject({
        totalCents: 750,
        buyer: { kind: 'member', memberId: memberId(1) },
        version: 1,
      });
      stale.cancel(actor(), new Date());
      await expect(repos.orders.save(stale)).rejects.toBeInstanceOf(
        ConcurrencyConflictError,
      );
    });

    it('pedido recebido = venda valendo com o order_id; cancelar a venda reabre; duas vendas valendo, não', async () => {
      const session = aSession(1, '2026-11-02');
      await repos.sessions.add(session);
      await repos.orders.add(
        anOrder(1, { createdAt: new Date('2026-11-01T10:00:00Z') }),
      );
      await repos.orders.add(
        anOrder(2, { createdAt: new Date('2026-11-01T09:00:00Z') }),
      );
      expect(
        (await repos.orders.listOpen(orgId(1), congId(1))).map(
          (o) => o.order.number,
        ),
      ).toEqual([2, 1]);
      expect(await repos.orders.countOpen(orgId(1), congId(1))).toBe(2);

      const sale = aSale(1, session, { order: 1 });
      await repos.sales.add(sale);
      expect(
        (await repos.orders.findById(orgId(1), orderId(1)))?.activeSaleId,
      ).toBe(saleId(1));
      expect(await repos.orders.countOpen(orgId(1), congId(1))).toBe(1);
      expect(
        (
          await repos.orders.listReceivedOn(
            orgId(1),
            congId(1),
            day('2026-11-02'),
          )
        ).map((o) => o.order.number),
      ).toEqual([1]);
      await expect(
        repos.sales.add(aSale(2, session, { order: 1 })),
      ).rejects.toBeInstanceOf(OrderAlreadyReceivedError);

      sale.cancel(cancelBy);
      await repos.sales.saveCancellation(sale);
      expect(
        (await repos.orders.listOpen(orgId(1), congId(1))).map(
          (o) => o.order.number,
        ),
      ).toEqual([2, 1]);
      // Reaberto, o pedido pode ser recebido de novo.
      await repos.sales.add(aSale(3, session, { order: 1 }));
      expect(
        (await repos.orders.findById(orgId(1), orderId(1)))?.activeSaleId,
      ).toBe(saleId(3));
    });

    it('caixa: um por congregação e por dia; acha pelo id e pela data, só na igreja', async () => {
      await repos.sessions.add(aSession(1, '2026-11-01'));
      await repos.sessions.add(aSession(2, '2026-11-01', { congregation: 2 }));
      await repos.sessions.add(aSession(3, '2026-11-02'));
      await expect(
        repos.sessions.add(aSession(4, '2026-11-01')),
      ).rejects.toBeInstanceOf(CashSessionAlreadyOpenError);

      const found = await repos.sessions.findById(orgId(), sessionId(1));
      expect(found).toMatchObject({
        congregationId: congId(1),
        openingCents: 5000,
        openedBy: actor(),
      });
      expect(found?.date.value).toBe('2026-11-01');
      expect(
        (await repos.sessions.findByDate(orgId(), congId(1), day('2026-11-02')))
          ?.id,
      ).toBe(sessionId(3));
      expect(
        await repos.sessions.findByDate(orgId(), congId(1), day('2026-11-03')),
      ).toBeNull();
      expect(await repos.sessions.findById(orgId(2), sessionId(1))).toBeNull();
    });

    it('venda: volta igual (itens, preços, forma, membro, data e hora), na ordem do caixa', async () => {
      const session = aSession(1);
      await repos.sessions.add(session);
      const two = Sale.create({
        id: saleId(2),
        session,
        items: [
          { productId: productId(2), quantity: 3, unitPriceCents: 450 },
          { productId: productId(1), quantity: 1, unitPriceCents: 700 },
        ],
        method: 'CREDIT',
        memberId: memberId(1),
        soldBy: actor(),
        soldAt: new Date('2026-11-01T22:10:00.000Z'),
      });
      await repos.sales.add(two);
      await repos.sales.add(
        aSale(1, session, { soldAt: new Date('2026-11-01T21:00:00.000Z') }),
      );

      const listed = await repos.sales.listBySession(orgId(), session.id);
      expect(listed.map((s) => s.id)).toEqual([saleId(1), saleId(2)]);
      // Mesmo com o id do caixa em mãos, outra igreja não vê nada (ADR 0003).
      expect(await repos.sales.listBySession(orgId(2), session.id)).toEqual([]);
      const back = await repos.sales.findById(orgId(), saleId(2));
      expect(back?.items).toEqual(two.items);
      expect(back).toMatchObject({
        method: 'CREDIT',
        memberId: memberId(1),
        totalCents: 2050,
        sessionId: session.id,
        soldAt: two.soldAt,
        cancellation: null,
      });
      expect(back?.date.value).toBe('2026-11-01');
      expect(await repos.sales.findById(orgId(2), saleId(2))).toBeNull();
    });

    it('venda: o cancelamento grava uma vez; de novo é recusado; inexistente é NotFound', async () => {
      const session = aSession(1);
      await repos.sessions.add(session);
      await repos.sales.add(aSale(1, session));

      const sale = (await repos.sales.findById(orgId(), saleId(1)))!;
      sale.cancel(cancelBy);
      await repos.sales.saveCancellation(sale);
      const back = await repos.sales.findById(orgId(), saleId(1));
      expect(back?.cancellation).toEqual({
        at: cancelBy.at,
        by: cancelBy.by,
        reason: 'lançado errado',
      });

      // Outra cópia, lida antes do cancelamento, tenta cancelar de novo: o banco é quem decide.
      const stale = aSale(1, session);
      stale.cancel({ ...cancelBy, reason: 'outro motivo' });
      await expect(repos.sales.saveCancellation(stale)).rejects.toBeInstanceOf(
        AlreadyCancelledError,
      );
      const ghost = aSale(9, session);
      ghost.cancel(cancelBy);
      await expect(repos.sales.saveCancellation(ghost)).rejects.toBeInstanceOf(
        SaleNotFoundError,
      );
    });

    it('fiados da congregação: só os a prazo, por membro, só da congregação e da igreja', async () => {
      const one = aSession(1);
      const other = aSession(2, '2026-11-01', { congregation: 2 });
      await repos.sessions.add(one);
      await repos.sessions.add(other);
      await repos.sales.add(aSale(1, one, { method: 'CREDIT', member: 1 }));
      await repos.sales.add(aSale(2, one, { method: 'CREDIT', member: 2 }));
      await repos.sales.add(aSale(3, one, { method: 'CASH' }));
      await repos.sales.add(aSale(4, other, { method: 'CREDIT', member: 1 }));

      const ids = async (member: number | null) =>
        (
          await repos.sales.listCredit(
            orgId(),
            congId(1),
            member === null ? null : memberId(member),
          )
        ).map((s) => s.id);
      expect(await ids(null)).toEqual([saleId(1), saleId(2)]);
      expect(await ids(1)).toEqual([saleId(1)]);
      expect(await repos.sales.listCredit(orgId(2), congId(1), null)).toEqual(
        [],
      );
    });

    it('recebimento: volta igual, por caixa e por membro, e o cancelamento segue a regra da venda', async () => {
      const session = aSession(1);
      await repos.sessions.add(session);
      await repos.payments.add(aPayment(1, session, 700, { method: 'CASH' }));
      await repos.payments.add(aPayment(2, session, 300, { member: 2 }));

      const back = await repos.payments.findById(orgId(), paymentId(1));
      expect(back).toMatchObject({
        memberId: memberId(1),
        amountCents: 700,
        method: 'CASH',
        sessionId: session.id,
        cancellation: null,
      });
      expect(back?.date.value).toBe('2026-11-01');
      expect(
        (await repos.payments.listBySession(orgId(), session.id)).map(
          (p) => p.id,
        ),
      ).toEqual([paymentId(1), paymentId(2)]);
      expect(await repos.payments.listBySession(orgId(2), session.id)).toEqual(
        [],
      );
      expect(
        (await repos.payments.list(orgId(), congId(1), memberId(2))).map(
          (p) => p.id,
        ),
      ).toEqual([paymentId(2)]);
      expect(await repos.payments.list(orgId(), congId(2), null)).toEqual([]);

      back!.cancel(cancelBy);
      await repos.payments.saveCancellation(back!);
      expect(
        (await repos.payments.findById(orgId(), paymentId(1)))?.cancellation
          ?.reason,
      ).toBe('lançado errado');
      await expect(
        repos.payments.saveCancellation(back!),
      ).rejects.toBeInstanceOf(AlreadyCancelledError);
      const ghost = aPayment(9, session, 100);
      ghost.cancel(cancelBy);
      await expect(
        repos.payments.saveCancellation(ghost),
      ).rejects.toBeInstanceOf(CreditPaymentNotFoundError);
    });

    it('limite: sem limite até definir; vale por congregação e por igreja; volta a sem limite', async () => {
      expect(await repos.limits.find(orgId(), congId(1))).toBeNull();
      await repos.limits.set(orgId(), congId(1), 10_000);
      await repos.limits.set(orgId(), congId(2), 0);
      expect(await repos.limits.find(orgId(), congId(1))).toBe(10_000);
      expect(await repos.limits.find(orgId(), congId(2))).toBe(0);
      expect(await repos.limits.find(orgId(2), congId(1))).toBeNull();
      await repos.limits.set(orgId(), congId(1), 5000);
      expect(await repos.limits.find(orgId(), congId(1))).toBe(5000);
      await repos.limits.set(orgId(), congId(1), null);
      expect(await repos.limits.find(orgId(), congId(1))).toBeNull();
    });

    it('fechamento: grava uma vez; outra cópia aberta tentando fechar é recusada', async () => {
      await repos.sessions.add(aSession(1));
      const session = (await repos.sessions.findById(orgId(), sessionId(1)))!;
      const stale = (await repos.sessions.findById(orgId(), sessionId(1)))!;
      const closedAt = new Date('2026-11-01T23:50:00.000Z');
      session.close({
        at: closedAt,
        by: actor(2),
        countedCents: 7200,
        expectedCents: 7300,
        note: 'faltou troco',
      });
      await repos.sessions.saveClosing(session);
      expect(
        (await repos.sessions.findById(orgId(), sessionId(1)))?.closing,
      ).toEqual({
        at: closedAt,
        by: actor(2),
        countedCents: 7200,
        expectedCents: 7300,
        note: 'faltou troco',
      });
      stale.close({
        at: closedAt,
        by: actor(),
        countedCents: 1,
        expectedCents: 1,
        note: '',
      });
      await expect(repos.sessions.saveClosing(stale)).rejects.toBeInstanceOf(
        RegisterClosedError,
      );
    });

    it('caixas do período: só as datas pedidas, da congregação e da igreja, do mais recente ao mais antigo', async () => {
      for (const [n, date] of [
        [1, '2026-10-31'],
        [2, '2026-11-01'],
        [3, '2026-11-02'],
        [4, '2026-11-03'],
      ] as const) {
        await repos.sessions.add(aSession(n, date));
      }
      await repos.sessions.add(aSession(5, '2026-11-02', { congregation: 2 }));
      const ids = (
        await repos.sessions.listByPeriod(
          orgId(),
          congId(1),
          day('2026-11-01'),
          day('2026-11-02'),
        )
      ).map((s) => s.id);
      expect(ids).toEqual([sessionId(3), sessionId(2)]);
      expect(
        await repos.sessions.listByPeriod(
          orgId(2),
          congId(1),
          day('2026-10-01'),
          day('2026-11-30'),
        ),
      ).toEqual([]);
    });

    it('vendas do período: pelo dia do caixa, inclusive as pontas, só da congregação', async () => {
      const oct31 = aSession(1, '2026-10-31');
      const nov1 = aSession(2, '2026-11-01');
      const nov2 = aSession(3, '2026-11-02');
      const other = aSession(4, '2026-11-01', { congregation: 2 });
      for (const s of [oct31, nov1, nov2, other]) await repos.sessions.add(s);
      await repos.sales.add(aSale(1, oct31));
      await repos.sales.add(aSale(2, nov1));
      await repos.sales.add(aSale(3, nov2));
      await repos.sales.add(aSale(4, other));
      const ids = (
        await repos.sales.listByPeriod(
          orgId(),
          congId(1),
          day('2026-11-01'),
          day('2026-11-02'),
        )
      ).map((s) => s.id);
      expect(ids).toEqual([saleId(2), saleId(3)]);
    });

    it('movimentos: voltam iguais, na ordem do caixa; estorno uma vez só; só da igreja', async () => {
      const session = aSession(1);
      await repos.sessions.add(session);
      const expense = anEntry(2, session, {
        kind: 'EXPENSE',
        method: 'PIX',
        amountCents: 850,
        at: new Date('2026-11-01T23:10:00.000Z'),
      });
      const withdrawal = anEntry(1, session, {
        at: new Date('2026-11-01T22:00:00.000Z'),
      });
      await repos.entries.add(expense);
      await repos.entries.add(withdrawal);

      const listed = await repos.entries.listBySession(orgId(), session.id);
      expect(listed.map((e) => e.id)).toEqual([entryId(1), entryId(2)]);
      expect(await repos.entries.findById(orgId(), entryId(2))).toMatchObject({
        kind: 'EXPENSE',
        method: 'PIX',
        amountCents: 850,
        description: 'levado à tesouraria',
        reversesId: null,
        createdAt: expense.createdAt,
      });
      expect(await repos.entries.findById(orgId(2), entryId(2))).toBeNull();
      expect(await repos.entries.listBySession(orgId(2), session.id)).toEqual(
        [],
      );

      const reverse = (n: number) =>
        withdrawal.reverse({
          id: entryId(n),
          session,
          reason: 'contou errado',
          by: actor(),
          at: new Date('2026-11-01T23:30:00.000Z'),
          alreadyReversed: false,
        });
      expect(await repos.entries.isReversed(orgId(), entryId(1))).toBe(false);
      await repos.entries.add(reverse(3));
      expect(await repos.entries.isReversed(orgId(), entryId(1))).toBe(true);
      expect(await repos.entries.isReversed(orgId(2), entryId(1))).toBe(false);
      await expect(repos.entries.add(reverse(4))).rejects.toBeInstanceOf(
        CashEntryNotReversibleError,
      );
    });
  });
}
