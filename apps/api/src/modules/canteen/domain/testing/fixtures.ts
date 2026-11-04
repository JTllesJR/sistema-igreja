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
import { ProductId, StockMovementId, SupplyId } from '../ids.js';

export const orgId = (n = 1): OrganizationId => OrganizationId.of(uuidFor(n));
export const congId = (n: number): CongregationId =>
  CongregationId.of(uuidFor(1000 + n));
export const productId = (n: number): ProductId =>
  ProductId.of(uuidFor(11_000 + n));
export const supplyId = (n: number): SupplyId =>
  SupplyId.of(uuidFor(12_000 + n));
export const movementId = (n: number): StockMovementId =>
  StockMovementId.of(uuidFor(13_000 + n));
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
