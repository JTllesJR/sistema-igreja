import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../platform/database/prisma.service.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import {
  ActorId,
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { CashEntry } from '../domain/cash.js';
import type {
  CashEntryRepository,
  CashSessionRepository,
  CreditLimitRepository,
  CreditPaymentRepository,
  OrderRepository,
  OrderWithSale,
  SaleRepository,
} from '../domain/canteen.repositories.js';
import {
  AlreadyCancelledError,
  CashEntryNotReversibleError,
  CashSessionAlreadyOpenError,
  CashSessionNotFoundError,
  CreditPaymentNotFoundError,
  OrderAlreadyReceivedError,
  OrderNotFoundError,
  RegisterClosedError,
  SaleNotFoundError,
} from '../domain/errors.js';
import {
  CashEntryId,
  CashSessionId,
  CreditPaymentId,
  CustomerId,
  OrderId,
  ProductId,
  SaleId,
} from '../domain/ids.js';
import { type Buyer, Order } from '../domain/orders.js';
import { failedSave } from './prisma-canteen.repositories.js';
import {
  type Cancellation,
  CashSession,
  CreditPayment,
  type ReceiptMethod,
  Sale,
} from '../domain/sales.js';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

function cancellationOf(row: {
  cancelledAt: Date | null;
  cancelledBy: string | null;
  cancelReason: string | null;
}): Cancellation | null {
  return row.cancelledAt && row.cancelledBy && row.cancelReason
    ? {
        at: row.cancelledAt,
        by: ActorId.of(row.cancelledBy),
        reason: row.cancelReason,
      }
    : null;
}

/**
 * Grava o cancelamento só se a linha ainda não estava cancelada (`WHERE cancelled_at IS NULL`): duas pessoas cancelando
 * ao mesmo tempo, uma ganha e a outra recebe "já cancelado". Nada atualizado: inexistente ou já cancelado.
 */
async function writeCancellation(
  update: (where: { cancelledAt: null }) => Promise<{ count: number }>,
  exists: () => Promise<unknown>,
  notFound: () => Error,
): Promise<void> {
  const { count } = await update({ cancelledAt: null });
  if (count === 1) return;
  throw (await exists()) ? new AlreadyCancelledError() : notFound();
}

const cancellationData = (c: Cancellation | null) => {
  if (!c) throw new Error('cancelamento ausente');
  return { cancelledAt: c.at, cancelledBy: c.by, cancelReason: c.reason };
};

function toSession(row: Prisma.CanteenCashSessionGetPayload<object>) {
  return CashSession.restore({
    id: CashSessionId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    date: CalendarDate.fromStoredDate(row.date),
    openingCents: row.openingCents,
    openedBy: ActorId.of(row.openedBy),
    closing:
      row.closedAt &&
      row.closedBy &&
      row.expectedCents !== null &&
      row.countedCents !== null
        ? {
            at: row.closedAt,
            by: ActorId.of(row.closedBy),
            expectedCents: row.expectedCents,
            countedCents: row.countedCents,
            note: row.closingNote,
          }
        : null,
  });
}

export class PrismaCashSessionRepository implements CashSessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(session: CashSession): Promise<void> {
    try {
      await this.prisma.canteenCashSession.create({
        data: {
          id: session.id,
          organizationId: session.organizationId,
          congregationId: session.congregationId,
          date: session.date.toDate(),
          openingCents: session.openingCents,
          openedBy: session.openedBy,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new CashSessionAlreadyOpenError();
      throw error;
    }
  }

  async findById(organizationId: OrganizationId, id: CashSessionId) {
    const row = await this.prisma.canteenCashSession.findFirst({
      where: { id, organizationId },
    });
    return row ? toSession(row) : null;
  }

  async findByDate(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: CalendarDate,
  ) {
    const row = await this.prisma.canteenCashSession.findFirst({
      where: { organizationId, congregationId, date: date.toDate() },
    });
    return row ? toSession(row) : null;
  }

  /** Só fecha o que ainda está aberto (`WHERE closed_at IS NULL`): dois fechamentos ao mesmo tempo, um ganha. */
  async saveClosing(session: CashSession): Promise<void> {
    const closing = session.closing;
    if (!closing) throw new Error('fechamento ausente');
    const key = { id: session.id, organizationId: session.organizationId };
    const { count } = await this.prisma.canteenCashSession.updateMany({
      where: { ...key, closedAt: null },
      data: {
        closedAt: closing.at,
        closedBy: closing.by,
        expectedCents: closing.expectedCents,
        countedCents: closing.countedCents,
        closingNote: closing.note,
      },
    });
    if (count === 1) return;
    throw (await this.prisma.canteenCashSession.findFirst({ where: key }))
      ? new RegisterClosedError()
      : new CashSessionNotFoundError();
  }

  async listByPeriod(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    from: CalendarDate,
    to: CalendarDate,
  ) {
    const rows = await this.prisma.canteenCashSession.findMany({
      where: {
        organizationId,
        congregationId,
        date: { gte: from.toDate(), lte: to.toDate() },
      },
      orderBy: { date: 'desc' },
    });
    return rows.map(toSession);
  }
}

const withItems = {
  items: { orderBy: { position: 'asc' } },
} satisfies Prisma.CanteenSaleInclude;

function toSale(
  row: Prisma.CanteenSaleGetPayload<{ include: typeof withItems }>,
): Sale {
  return Sale.restore({
    id: SaleId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    sessionId: CashSessionId.of(row.sessionId),
    date: CalendarDate.fromStoredDate(row.date),
    items: row.items.map((i) => ({
      productId: ProductId.of(i.productId),
      quantity: i.quantity,
      unitPriceCents: i.unitPriceCents,
    })),
    method: row.method,
    memberId: row.memberId,
    soldBy: ActorId.of(row.soldBy),
    soldAt: row.soldAt,
    cancellation: cancellationOf(row),
    orderId: row.orderId ? OrderId.of(row.orderId) : null,
  });
}

export class PrismaSaleRepository implements SaleRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Venda e itens na mesma transação. Não dá para criar os itens aninhados: o Prisma preencheria sozinho o
   * `organization_id` do item pela venda e recusaria repeti-lo, mas o item precisa dele na chave composta do produto.
   */
  async add(sale: Sale): Promise<void> {
    try {
      await this.#insert(sale);
    } catch (error) {
      // O índice parcial (uma venda valendo por pedido): o segundo "Receber" simultâneo cai aqui.
      if (
        sale.orderId !== null &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new OrderAlreadyReceivedError();
      }
      throw error;
    }
  }

  async #insert(sale: Sale): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.canteenSale.create({
        data: {
          id: sale.id,
          organizationId: sale.organizationId,
          congregationId: sale.congregationId,
          sessionId: sale.sessionId,
          date: sale.date.toDate(),
          method: sale.method,
          memberId: sale.memberId,
          soldBy: sale.soldBy,
          soldAt: sale.soldAt,
          orderId: sale.orderId,
        },
      }),
      this.prisma.canteenSaleItem.createMany({
        data: sale.items.map((item, position) => ({
          organizationId: sale.organizationId,
          saleId: sale.id,
          position,
          productId: item.productId,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
        })),
      }),
    ]);
  }

  saveCancellation(sale: Sale): Promise<void> {
    const key = { id: sale.id, organizationId: sale.organizationId };
    return writeCancellation(
      (open) =>
        this.prisma.canteenSale.updateMany({
          where: { ...key, ...open },
          data: cancellationData(sale.cancellation),
        }),
      () => this.prisma.canteenSale.findFirst({ where: key }),
      () => new SaleNotFoundError(),
    );
  }

  async findById(organizationId: OrganizationId, id: SaleId) {
    const row = await this.prisma.canteenSale.findFirst({
      where: { id, organizationId },
      include: withItems,
    });
    return row ? toSale(row) : null;
  }

  async listBySession(
    organizationId: OrganizationId,
    sessionId: CashSessionId,
  ) {
    const rows = await this.prisma.canteenSale.findMany({
      where: { organizationId, sessionId },
      include: withItems,
      orderBy: { soldAt: 'asc' },
    });
    return rows.map(toSale);
  }

  async listCredit(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    memberId: string | null,
  ) {
    const rows = await this.prisma.canteenSale.findMany({
      where: {
        organizationId,
        congregationId,
        method: 'CREDIT',
        ...(memberId === null ? {} : { memberId }),
      },
      include: withItems,
      orderBy: { soldAt: 'asc' },
    });
    return rows.map(toSale);
  }

  async listByPeriod(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    from: CalendarDate,
    to: CalendarDate,
  ) {
    const rows = await this.prisma.canteenSale.findMany({
      where: {
        organizationId,
        congregationId,
        date: { gte: from.toDate(), lte: to.toDate() },
      },
      include: withItems,
      orderBy: { soldAt: 'asc' },
    });
    return rows.map(toSale);
  }
}

function toPayment(
  row: Prisma.CanteenCreditPaymentGetPayload<object>,
): CreditPayment {
  return CreditPayment.restore({
    id: CreditPaymentId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    sessionId: CashSessionId.of(row.sessionId),
    date: CalendarDate.fromStoredDate(row.date),
    memberId: row.memberId,
    amountCents: row.amountCents,
    // O CHECK do banco garante que recebimento nunca é fiado.
    method: row.method as ReceiptMethod,
    receivedBy: ActorId.of(row.receivedBy),
    receivedAt: row.receivedAt,
    cancellation: cancellationOf(row),
  });
}

export class PrismaCreditPaymentRepository implements CreditPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(payment: CreditPayment): Promise<void> {
    await this.prisma.canteenCreditPayment.create({
      data: {
        id: payment.id,
        organizationId: payment.organizationId,
        congregationId: payment.congregationId,
        sessionId: payment.sessionId,
        date: payment.date.toDate(),
        memberId: payment.memberId,
        amountCents: payment.amountCents,
        method: payment.method,
        receivedBy: payment.receivedBy,
        receivedAt: payment.receivedAt,
      },
    });
  }

  saveCancellation(payment: CreditPayment): Promise<void> {
    const key = { id: payment.id, organizationId: payment.organizationId };
    return writeCancellation(
      (open) =>
        this.prisma.canteenCreditPayment.updateMany({
          where: { ...key, ...open },
          data: cancellationData(payment.cancellation),
        }),
      () => this.prisma.canteenCreditPayment.findFirst({ where: key }),
      () => new CreditPaymentNotFoundError(),
    );
  }

  async findById(organizationId: OrganizationId, id: CreditPaymentId) {
    const row = await this.prisma.canteenCreditPayment.findFirst({
      where: { id, organizationId },
    });
    return row ? toPayment(row) : null;
  }

  async listBySession(
    organizationId: OrganizationId,
    sessionId: CashSessionId,
  ) {
    const rows = await this.prisma.canteenCreditPayment.findMany({
      where: { organizationId, sessionId },
      orderBy: { receivedAt: 'asc' },
    });
    return rows.map(toPayment);
  }

  async list(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    memberId: string | null,
  ) {
    const rows = await this.prisma.canteenCreditPayment.findMany({
      where: {
        organizationId,
        congregationId,
        ...(memberId === null ? {} : { memberId }),
      },
      orderBy: { receivedAt: 'asc' },
    });
    return rows.map(toPayment);
  }
}

export class PrismaCreditLimitRepository implements CreditLimitRepository {
  constructor(private readonly prisma: PrismaService) {}

  async find(organizationId: OrganizationId, congregationId: CongregationId) {
    const row = await this.prisma.canteenCreditLimit.findUnique({
      where: {
        organizationId_congregationId: { organizationId, congregationId },
      },
    });
    return row?.limitCents ?? null;
  }

  async set(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    limitCents: number | null,
  ) {
    // Sem limite = sem linha (ADR 0027, item 9).
    if (limitCents === null) {
      await this.prisma.canteenCreditLimit.deleteMany({
        where: { organizationId, congregationId },
      });
      return;
    }
    await this.prisma.canteenCreditLimit.upsert({
      where: {
        organizationId_congregationId: { organizationId, congregationId },
      },
      create: { organizationId, congregationId, limitCents },
      update: { limitCents },
    });
  }
}

function toEntry(row: Prisma.CanteenCashEntryGetPayload<object>): CashEntry {
  return CashEntry.restore({
    id: CashEntryId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    sessionId: CashSessionId.of(row.sessionId),
    kind: row.kind,
    // O CHECK do banco garante que movimento nunca é "fiado".
    method: row.method as ReceiptMethod,
    amountCents: row.amountCents,
    description: row.description,
    reversesId: row.reversesId === null ? null : CashEntryId.of(row.reversesId),
    createdBy: ActorId.of(row.createdBy),
    createdAt: row.createdAt,
  });
}

export class PrismaCashEntryRepository implements CashEntryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(entry: CashEntry): Promise<void> {
    try {
      await this.prisma.canteenCashEntry.create({
        data: {
          id: entry.id,
          organizationId: entry.organizationId,
          congregationId: entry.congregationId,
          sessionId: entry.sessionId,
          kind: entry.kind,
          method: entry.method,
          amountCents: entry.amountCents,
          description: entry.description,
          reversesId: entry.reversesId,
          createdBy: entry.createdBy,
          createdAt: entry.createdAt,
        },
      });
    } catch (error) {
      // O índice único de `reverses_id`: alguém estornou primeiro.
      if (isUniqueViolation(error)) throw new CashEntryNotReversibleError();
      throw error;
    }
  }

  async findById(organizationId: OrganizationId, id: CashEntryId) {
    const row = await this.prisma.canteenCashEntry.findFirst({
      where: { id, organizationId },
    });
    return row ? toEntry(row) : null;
  }

  async isReversed(organizationId: OrganizationId, id: CashEntryId) {
    return (
      (await this.prisma.canteenCashEntry.count({
        where: { organizationId, reversesId: id },
      })) > 0
    );
  }

  async listBySession(
    organizationId: OrganizationId,
    sessionId: CashSessionId,
  ) {
    const rows = await this.prisma.canteenCashEntry.findMany({
      where: { organizationId, sessionId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toEntry);
  }
}

// --- Pedidos (ADR 0033) -----------------------------------------------------------------------------------------------

const orderInclude = {
  items: { orderBy: { position: 'asc' } },
  // A venda valendo (no máximo uma, pelo índice parcial): é ela que diz se o pedido foi recebido.
  sales: {
    where: { cancelledAt: null },
    select: { id: true, date: true },
  },
} as const satisfies Prisma.CanteenOrderInclude;
type OrderRow = Prisma.CanteenOrderGetPayload<{ include: typeof orderInclude }>;

function toOrder(row: OrderRow): OrderWithSale {
  const buyer: Buyer = row.memberId
    ? { kind: 'member', memberId: row.memberId }
    : row.customerId
      ? { kind: 'customer', customerId: CustomerId.of(row.customerId) }
      : { kind: 'name', name: row.customerName ?? '' };
  return {
    order: Order.restore({
      id: OrderId.of(row.id),
      organizationId: OrganizationId.of(row.organizationId),
      congregationId: CongregationId.of(row.congregationId),
      number: row.number,
      buyer,
      items: row.items.map((i) => ({
        productId: ProductId.of(i.productId),
        quantity: i.quantity,
        unitPriceCents: i.unitPriceCents,
      })),
      status: row.status,
      createdBy: ActorId.of(row.createdBy),
      createdAt: row.createdAt,
      cancelledBy: row.cancelledBy ? ActorId.of(row.cancelledBy) : null,
      cancelledAt: row.cancelledAt,
      version: row.version,
    }),
    activeSaleId: row.sales[0]?.id ?? null,
  };
}

const buyerColumns = (buyer: Buyer) => ({
  memberId: buyer.kind === 'member' ? buyer.memberId : null,
  customerId: buyer.kind === 'customer' ? buyer.customerId : null,
  customerName: buyer.kind === 'name' ? buyer.name : null,
});

const itemRows = (order: Order) =>
  order.items.map((item, position) => ({
    organizationId: order.organizationId,
    orderId: order.id,
    position,
    productId: item.productId,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
  }));

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** O número é o maior da congregação + 1; se outro pedido pegar o mesmo número no meio, tenta de novo. */
  async add(order: Order): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      const last = await this.prisma.canteenOrder.aggregate({
        where: {
          organizationId: order.organizationId,
          congregationId: order.congregationId,
        },
        _max: { number: true },
      });
      try {
        await this.prisma.$transaction([
          this.prisma.canteenOrder.create({
            data: {
              id: order.id,
              organizationId: order.organizationId,
              congregationId: order.congregationId,
              number: (last._max.number ?? 0) + 1,
              ...buyerColumns(order.buyer),
              status: order.status,
              createdBy: order.createdBy,
              createdAt: order.createdAt,
              version: 0,
            },
          }),
          this.prisma.canteenOrderItem.createMany({ data: itemRows(order) }),
        ]);
        return;
      } catch (error) {
        const clash =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002';
        if (!clash || attempt >= 3) throw error;
      }
    }
  }

  async save(order: Order): Promise<void> {
    const key = { id: order.id, organizationId: order.organizationId };
    const [{ count }] = await this.prisma.$transaction([
      this.prisma.canteenOrder.updateMany({
        where: { ...key, version: order.version },
        data: {
          ...buyerColumns(order.buyer),
          status: order.status,
          cancelledBy: order.cancelledBy,
          cancelledAt: order.cancelledAt,
          version: { increment: 1 },
        },
      }),
    ]);
    if (count === 0) {
      await failedSave(
        this.prisma.canteenOrder.findFirst({
          where: key,
          select: { id: true },
        }),
        () => new OrderNotFoundError(),
      );
    }
    // Os itens são trocados por inteiro (o pedido não é dinheiro): só depois que a versão conferiu.
    await this.prisma.$transaction([
      this.prisma.canteenOrderItem.deleteMany({
        where: { organizationId: order.organizationId, orderId: order.id },
      }),
      this.prisma.canteenOrderItem.createMany({ data: itemRows(order) }),
    ]);
  }

  async findById(organizationId: OrganizationId, id: OrderId) {
    const row = await this.prisma.canteenOrder.findFirst({
      where: { id, organizationId },
      include: orderInclude,
    });
    return row ? toOrder(row) : null;
  }

  async listOpen(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ) {
    const rows = await this.prisma.canteenOrder.findMany({
      where: {
        organizationId,
        congregationId,
        status: 'OPEN',
        sales: { none: { cancelledAt: null } },
      },
      include: orderInclude,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toOrder);
  }

  async listReceivedOn(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: CalendarDate,
  ) {
    const rows = await this.prisma.canteenOrder.findMany({
      where: {
        organizationId,
        congregationId,
        sales: { some: { cancelledAt: null, date: date.toDate() } },
      },
      include: orderInclude,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toOrder);
  }

  async hasCustomer(organizationId: OrganizationId, customerId: CustomerId) {
    return (
      (await this.prisma.canteenOrder.count({
        where: { organizationId, customerId },
      })) > 0
    );
  }

  countOpen(organizationId: OrganizationId, congregationId: CongregationId) {
    return this.prisma.canteenOrder.count({
      where: {
        organizationId,
        congregationId,
        status: 'OPEN',
        sales: { none: { cancelledAt: null } },
      },
    });
  }
}
