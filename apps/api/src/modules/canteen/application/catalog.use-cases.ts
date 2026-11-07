import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import {
  type MovementReason,
  Product,
  StockMovement,
  Supply,
  type Unit,
  anyNegativeStock,
  stockBalances,
} from '../domain/catalog.js';
import type {
  ProductRepository,
  StockMovementRepository,
  SupplyRepository,
} from '../domain/canteen.repositories.js';
import {
  CanteenAccessDeniedError,
  CongregationUnavailableError,
  InsufficientStockError,
  ProductNotFoundError,
  StockMovementNotFoundError,
  SupplyNotFoundError,
} from '../domain/errors.js';
import { ProductId, StockMovementId, SupplyId } from '../domain/ids.js';
import type { CanteenAccess, CongregationDirectory } from './ports.js';

export const audited = (
  audit: AuditLog,
  context: RequestContext,
  action: string,
  entity: string,
  entityId: string,
  metadata?: Record<string, string | number | boolean | null>,
) =>
  audit.record({
    organizationId: context.organizationId,
    actorId: context.actorId,
    action,
    entity,
    entityId,
    ...(metadata ? { metadata } : {}),
  });

/** Lê a Cantina da congregação; fora do escopo é "sem permissão" (a tela nem oferece a congregação). */
function readable(access: CanteenAccess, raw: string): CongregationId {
  const congregationId = CongregationId.of(raw);
  if (!access.canRead(congregationId)) throw new CanteenAccessDeniedError();
  return congregationId;
}

/** A congregação existe, está ativa e o usuário cuida da Cantina dela. */
export async function manageable(
  directory: CongregationDirectory,
  context: RequestContext,
  access: CanteenAccess,
  raw: string,
): Promise<CongregationId> {
  const congregationId = CongregationId.of(raw);
  if (!access.canManage(congregationId)) throw new CanteenAccessDeniedError();
  const status = await directory.statusOf(
    context.organizationId,
    congregationId,
  );
  if (status !== 'ACTIVE') throw new CongregationUnavailableError();
  return congregationId;
}

/** Algo da Cantina que o usuário pode alterar; senão, "não existe" (se nem vê) ou "sem permissão". */
function writable<T extends { congregationId: CongregationId }>(
  item: T | null,
  access: CanteenAccess,
  notFound: () => Error,
): T {
  if (!item || !access.canRead(item.congregationId)) throw notFound();
  if (!access.canManage(item.congregationId)) {
    throw new CanteenAccessDeniedError();
  }
  return item;
}

// --- Onde a pessoa atua ------------------------------------------------------------------------------------------------

/**
 * As congregações em que a pessoa vê a Cantina, com o nome: quem tem SÓ a Cantina não tem `organization:read` (ADR 0027,
 * item 5), e a tela precisa saber onde ela atua.
 */
export class ListCanteenCongregationsUseCase {
  constructor(private readonly directory: CongregationDirectory) {}

  /** `cash`: as congregações cujo caixa a pessoa consulta (o Tesoureiro não lê a Cantina, só o caixa). */
  async execute(
    context: RequestContext,
    access: CanteenAccess,
    which: 'read' | 'cash' = 'read',
  ) {
    const sees = (id: CongregationId) =>
      which === 'cash' ? access.canReadCash(id) : access.canRead(id);
    return (await this.directory.list(context.organizationId))
      .filter((c) => c.status === 'ACTIVE' && sees(c.id))
      .map((c) => ({
        id: c.id,
        name: c.name,
        isHeadquarters: c.isHeadquarters,
      }));
  }
}

// --- Cardápio (CAN-04) -------------------------------------------------------------------------------------------------

export interface ProductView {
  id: string;
  congregationId: string;
  name: string;
  priceCents: number;
  active: boolean;
}

const toProductView = (p: Product): ProductView => ({
  id: p.id,
  congregationId: p.congregationId,
  name: p.name,
  priceCents: p.priceCents,
  active: p.active,
});

export class ListProductsUseCase {
  constructor(private readonly products: ProductRepository) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string },
  ): Promise<ProductView[]> {
    const congregationId = readable(access, query.congregationId);
    return (
      await this.products.list(context.organizationId, [congregationId])
    ).map(toProductView);
  }
}

export class CreateProductUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly directory: CongregationDirectory,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: { congregationId: string; name: string; priceCents: number },
  ): Promise<ProductView> {
    const congregationId = await manageable(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const product = Product.create({
      id: ProductId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      name: command.name,
      priceCents: command.priceCents,
    });
    await this.products.add(product);
    await audited(
      this.audit,
      context,
      'canteen.product_created',
      'canteen_product',
      product.id,
      {
        priceCents: product.priceCents,
      },
    );
    return toProductView(product);
  }
}

export class UpdateProductUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    id: string,
    command: { name: string; priceCents: number; active: boolean },
  ): Promise<ProductView> {
    const product = writable(
      await this.products.findById(context.organizationId, ProductId.of(id)),
      access,
      () => new ProductNotFoundError(),
    );
    product.update(command);
    await this.products.save(product);
    await audited(
      this.audit,
      context,
      'canteen.product_updated',
      'canteen_product',
      product.id,
      {
        priceCents: product.priceCents,
        active: product.active,
      },
    );
    return toProductView(product);
  }
}

// --- Insumos e estoque (CAN-01 a CAN-03) -------------------------------------------------------------------------------

export interface SupplyView {
  id: string;
  congregationId: string;
  name: string;
  unit: Unit;
  costCents: number;
  minimumMilli: number;
  active: boolean;
  balanceMilli: number;
  /** Alerta de estoque mínimo (CAN-03): saldo abaixo do mínimo. */
  belowMinimum: boolean;
}

export interface MovementView {
  id: string;
  supplyId: string;
  reason: MovementReason;
  quantityMilli: number;
  note: string | null;
  date: string;
}

export interface StockView {
  supplies: SupplyView[];
  /** Os mais recentes primeiro. */
  movements: MovementView[];
}

/** Os insumos com o saldo e o alerta de mínimo, e os movimentos da congregação. */
export class GetStockUseCase {
  constructor(
    private readonly supplies: SupplyRepository,
    private readonly movements: StockMovementRepository,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string },
  ): Promise<StockView> {
    const congregationId = readable(access, query.congregationId);
    const [supplies, movements] = await Promise.all([
      this.supplies.list(context.organizationId, [congregationId]),
      this.movements.list(context.organizationId, congregationId),
    ]);
    const balances = stockBalances(movements);
    return {
      supplies: supplies.map((s) => {
        const balanceMilli = balances.get(s.id) ?? 0;
        return {
          id: s.id,
          congregationId: s.congregationId,
          name: s.name,
          unit: s.unit,
          costCents: s.costCents,
          minimumMilli: s.minimumMilli,
          active: s.active,
          balanceMilli,
          belowMinimum: s.active && balanceMilli < s.minimumMilli,
        };
      }),
      movements: [...movements].reverse().map((m) => ({
        id: m.id,
        supplyId: m.supplyId,
        reason: m.reason,
        quantityMilli: m.quantityMilli,
        note: m.note,
        date: m.date.value,
      })),
    };
  }
}

export interface SupplyCommand {
  name: string;
  unit: Unit;
  costCents: number;
  minimumMilli: number;
}

export class CreateSupplyUseCase {
  constructor(
    private readonly supplies: SupplyRepository,
    private readonly directory: CongregationDirectory,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: SupplyCommand & { congregationId: string },
  ): Promise<{ id: string }> {
    const congregationId = await manageable(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const supply = Supply.create({
      id: SupplyId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      name: command.name,
      unit: command.unit,
      costCents: command.costCents,
      minimumMilli: command.minimumMilli,
    });
    await this.supplies.add(supply);
    await audited(
      this.audit,
      context,
      'canteen.supply_created',
      'canteen_supply',
      supply.id,
    );
    return { id: supply.id };
  }
}

export class UpdateSupplyUseCase {
  constructor(
    private readonly supplies: SupplyRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    id: string,
    command: SupplyCommand & { active: boolean },
  ): Promise<void> {
    const supply = writable(
      await this.supplies.findById(context.organizationId, SupplyId.of(id)),
      access,
      () => new SupplyNotFoundError(),
    );
    supply.update(command);
    await this.supplies.save(supply);
    await audited(
      this.audit,
      context,
      'canteen.supply_updated',
      'canteen_supply',
      supply.id,
      {
        active: supply.active,
      },
    );
  }
}

/** Compra, consumo ou perda. A saída maior que o saldo é recusada (o estoque não fica negativo). */
export class RecordMovementUseCase {
  constructor(
    private readonly supplies: SupplyRepository,
    private readonly movements: StockMovementRepository,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: {
      supplyId: string;
      reason: MovementReason;
      quantityMilli: number;
      note: string | null;
      date: string;
    },
  ): Promise<{ id: string }> {
    const supply = writable(
      await this.supplies.findById(
        context.organizationId,
        SupplyId.of(command.supplyId),
      ),
      access,
      () => new SupplyNotFoundError(),
    );
    const movement = StockMovement.create({
      id: StockMovementId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId: supply.congregationId,
      supplyId: supply.id,
      reason: command.reason,
      quantityMilli: command.quantityMilli,
      note: command.note,
      date: CalendarDate.parse(command.date, 'date'),
    });
    // shortcut: o saldo é conferido aqui, não numa trava no banco (duas saídas ao mesmo tempo passariam); estoque não é
    // dinheiro e o movimento errado se desfaz; travar o insumo se a Cantina tiver muita gente lançando ao mesmo tempo.
    const current = await this.movements.list(
      context.organizationId,
      supply.congregationId,
    );
    if (anyNegativeStock([...current, movement])) {
      throw new InsufficientStockError();
    }
    await this.movements.add(movement);
    await audited(
      this.audit,
      context,
      'canteen.stock_moved',
      'canteen_stock_movement',
      movement.id,
      {
        reason: movement.reason,
        quantityMilli: movement.quantityMilli,
      },
    );
    return { id: movement.id };
  }
}

/** Desfaz um movimento lançado errado, se o estoque não ficar negativo. */
export class RemoveMovementUseCase {
  constructor(
    private readonly movements: StockMovementRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    id: string,
  ): Promise<void> {
    const movement = writable(
      await this.movements.findById(
        context.organizationId,
        StockMovementId.of(id),
      ),
      access,
      () => new StockMovementNotFoundError(),
    );
    const rest = (
      await this.movements.list(context.organizationId, movement.congregationId)
    ).filter((m) => m.id !== movement.id);
    if (anyNegativeStock(rest)) throw new InsufficientStockError();
    await this.movements.remove(context.organizationId, movement.id);
    await audited(
      this.audit,
      context,
      'canteen.stock_movement_removed',
      'canteen_stock_movement',
      movement.id,
      {
        reason: movement.reason,
        quantityMilli: movement.quantityMilli,
      },
    );
  }
}
