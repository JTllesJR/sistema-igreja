import { Order, type Buyer } from '../orders.js';
import { CalendarDate } from '../../../../shared/domain/calendar-date.js';
import {
  CongregationId,
  OrganizationId,
} from '../../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../../shared/testing/uuid-for.js';
import {
  type MovementReason,
  Product,
  StockMovement,
  Supply,
  type Unit,
} from '../catalog.js';
import { CashEntry, type CashEntryKind } from '../cash.js';
import {
  CashEntryId,
  CashSessionId,
  CreditPaymentId,
  CategoryId,
  CustomerId,
  OrderId,
  ProductId,
  SaleId,
  StockMovementId,
  SupplyId,
} from '../ids.js';
import {
  CashSession,
  CreditPayment,
  type PaymentMethod,
  type ReceiptMethod,
  Sale,
} from '../sales.js';
import { ActorId } from '../../../../shared/domain/identifiers.js';

export const orgId = (n = 1): OrganizationId => OrganizationId.of(uuidFor(n));
export const congId = (n: number): CongregationId =>
  CongregationId.of(uuidFor(1000 + n));
export const productId = (n: number): ProductId =>
  ProductId.of(uuidFor(11_000 + n));
export const categoryId = (n: number): CategoryId =>
  CategoryId.of(uuidFor(19_000 + n));
export const customerId = (n: number): CustomerId =>
  CustomerId.of(uuidFor(20_000 + n));
export const orderId = (n: number): OrderId => OrderId.of(uuidFor(21_000 + n));
export const supplyId = (n: number): SupplyId =>
  SupplyId.of(uuidFor(12_000 + n));
export const movementId = (n: number): StockMovementId =>
  StockMovementId.of(uuidFor(13_000 + n));
export const sessionId = (n: number): CashSessionId =>
  CashSessionId.of(uuidFor(14_000 + n));
export const saleId = (n: number): SaleId => SaleId.of(uuidFor(15_000 + n));
export const paymentId = (n: number): CreditPaymentId =>
  CreditPaymentId.of(uuidFor(16_000 + n));
export const memberId = (n: number): string => uuidFor(17_000 + n);
export const entryId = (n: number): CashEntryId =>
  CashEntryId.of(uuidFor(19_000 + n));
export const actor = (n = 1): ActorId => ActorId.of(uuidFor(18_000 + n));
export const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'date');

/** Onde nasce: igreja 1, congregação 1, salvo pedido. */
interface Where {
  organization?: number;
  congregation?: number;
}

export const aProduct = (
  n: number,
  name = `Produto ${n}`,
  priceCents = 500,
  where: Where = {},
) =>
  Product.create({
    id: productId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    name,
    priceCents,
  });

export const aSupply = (
  n: number,
  options: { name?: string; unit?: Unit; minimumMilli?: number } = {},
  where: Where = {},
) =>
  Supply.create({
    id: supplyId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    name: options.name ?? `Insumo ${n}`,
    unit: options.unit ?? 'un',
    costCents: 100,
    minimumMilli: options.minimumMilli ?? 5000,
  });

/** Por padrão: compra de 10 unidades do insumo 1. */
export const aMovement = (
  n: number,
  options: {
    supply?: number;
    reason?: MovementReason;
    quantityMilli?: number;
    note?: string | null;
  } = {},
  where: Where = {},
) =>
  StockMovement.create({
    id: movementId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    supplyId: supplyId(options.supply ?? 1),
    reason: options.reason ?? 'PURCHASE',
    quantityMilli: options.quantityMilli ?? 10_000,
    note: options.note ?? null,
    date: day('2026-10-29'),
  });

/** O caixa `n` do dia `date` (aberto com R$ 50 de troco). */
export const aSession = (n: number, date = '2026-11-01', where: Where = {}) =>
  CashSession.restore({
    id: sessionId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    date: day(date),
    openingCents: 5000,
    openedBy: actor(),
  });

/** Uma venda de `quantity` do produto 1 a R$ 5,00, no caixa dado. Fiado leva o membro 1, salvo pedido. */
export const aSale = (
  n: number,
  session: CashSession,
  options: {
    method?: PaymentMethod;
    member?: number;
    quantity?: number;
    unitPriceCents?: number;
    soldAt?: Date;
    order?: number;
  } = {},
) => {
  const method = options.method ?? 'CASH';
  return Sale.create({
    id: saleId(n),
    session,
    items: [
      {
        productId: productId(1),
        quantity: options.quantity ?? 1,
        unitPriceCents: options.unitPriceCents ?? 500,
      },
    ],
    method,
    memberId: method === 'CREDIT' ? memberId(options.member ?? 1) : null,
    soldBy: actor(),
    soldAt: options.soldAt ?? new Date(`${session.date.value}T22:00:00.000Z`),
    orderId: options.order === undefined ? null : orderId(options.order),
  });
};

export const aPayment = (
  n: number,
  session: CashSession,
  amountCents: number,
  options: { member?: number; method?: ReceiptMethod } = {},
) =>
  CreditPayment.receive({
    id: paymentId(n),
    session,
    memberId: memberId(options.member ?? 1),
    amountCents,
    method: options.method ?? 'PIX',
    receivedBy: actor(),
    receivedAt: new Date(`${session.date.value}T22:30:00.000Z`),
  });

/** Movimento `n` do caixa: por padrão, sangria de R$ 10,00 em dinheiro. */
export const anEntry = (
  n: number,
  session: CashSession,
  options: {
    kind?: CashEntryKind;
    method?: ReceiptMethod;
    amountCents?: number;
    at?: Date;
  } = {},
) =>
  CashEntry.record({
    id: entryId(n),
    session,
    kind: options.kind ?? 'WITHDRAWAL',
    method: options.method ?? 'CASH',
    amountCents: options.amountCents ?? 1000,
    description: 'levado à tesouraria',
    by: actor(),
    at: options.at ?? new Date(session.date.value + 'T23:00:00.000Z'),
  });

/** Pedido aberto: por padrão, para um nome digitado, com o produto 1 da congregação 1. */
export const anOrder = (
  n: number,
  options: {
    congregation?: number;
    buyer?: Buyer;
    createdAt?: Date;
    quantity?: number;
  } = {},
) =>
  Order.create({
    id: orderId(n),
    organizationId: orgId(1),
    congregationId: congId(options.congregation ?? 1),
    number: 0,
    buyer: options.buyer ?? { kind: 'name', name: `Cliente ${n}` },
    items: [
      {
        productId: productId(1),
        quantity: options.quantity ?? 1,
        unitPriceCents: 500,
      },
    ],
    createdBy: actor(),
    createdAt:
      options.createdAt ?? new Date(`2026-11-01T1${n % 10}:00:00.000Z`),
  });
