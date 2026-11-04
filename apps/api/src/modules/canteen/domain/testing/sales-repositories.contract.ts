import { beforeEach, describe, expect, it } from 'vitest';
import type {
  CashSessionRepository,
  CreditLimitRepository,
  CreditPaymentRepository,
  SaleRepository,
} from '../canteen.repositories.js';
import {
  AlreadyCancelledError,
  CashSessionAlreadyOpenError,
  CreditPaymentNotFoundError,
  SaleNotFoundError,
} from '../errors.js';
import { Sale } from '../sales.js';
import {
  aPayment,
  aSale,
  aSession,
  actor,
  congId,
  day,
  memberId,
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
  });
}
