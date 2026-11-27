import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../platform/database/prisma.service.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ConcurrencyConflictError } from '../../../shared/domain/concurrency-conflict.error.js';
import {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../shared/domain/text.js';
import { Customer } from '../domain/customers.js';
import {
  Category,
  Product,
  StockMovement,
  Supply,
  type Unit,
} from '../domain/catalog.js';
import type {
  CategoryRepository,
  CustomerRepository,
  CongregationScope,
  ProductRepository,
  StockMovementRepository,
  SupplyRepository,
} from '../domain/canteen.repositories.js';
import {
  CategoryNotFoundError,
  CustomerNotFoundError,
  NameInUseError,
  ProductNotFoundError,
  SupplyNotFoundError,
} from '../domain/errors.js';
import {
  CategoryId,
  CustomerId,
  ProductId,
  StockMovementId,
  SupplyId,
} from '../domain/ids.js';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

/** Lista vazia = `IN ()` = nenhuma linha; `null` = a igreja toda. */
const inScope = (scope: CongregationScope) =>
  scope === null ? {} : { congregationId: { in: [...scope] } };

/** Nome único: a violação do índice vira o erro do domínio, no `add` e no `save`. */
async function namedWrite(write: () => Promise<unknown>): Promise<void> {
  try {
    await write();
  } catch (error) {
    if (isUniqueViolation(error)) throw new NameInUseError();
    throw error;
  }
}

/** `UPDATE ... WHERE version = ?` não pegou nada: inexistente ou versão velha. */
export async function failedSave(
  exists: Promise<unknown>,
  notFound: () => Error,
): Promise<never> {
  throw (await exists) ? new ConcurrencyConflictError() : notFound();
}

const byName = <T extends { name: string }>(items: T[]) =>
  items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

function toProduct(row: Prisma.CanteenProductGetPayload<object>): Product {
  return Product.restore({
    id: ProductId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    name: row.name,
    priceCents: row.priceCents,
    active: row.active,
    categoryId: row.categoryId ? CategoryId.of(row.categoryId) : null,
    photoId: row.photoFileId,
    version: row.version,
  });
}

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  add(p: Product): Promise<void> {
    return namedWrite(() =>
      this.prisma.canteenProduct.create({
        data: {
          id: p.id,
          organizationId: p.organizationId,
          congregationId: p.congregationId,
          name: p.name,
          nameKey: comparisonKey(p.name),
          priceCents: p.priceCents,
          active: p.active,
          categoryId: p.categoryId,
          photoFileId: p.photoId,
          version: 0,
        },
      }),
    );
  }

  async save(p: Product): Promise<void> {
    let count = 0;
    await namedWrite(async () => {
      ({ count } = await this.prisma.canteenProduct.updateMany({
        where: {
          id: p.id,
          organizationId: p.organizationId,
          version: p.version,
        },
        data: {
          name: p.name,
          nameKey: comparisonKey(p.name),
          priceCents: p.priceCents,
          active: p.active,
          categoryId: p.categoryId,
          photoFileId: p.photoId,
          version: { increment: 1 },
        },
      }));
    });
    if (count === 0) {
      await failedSave(
        this.prisma.canteenProduct.findFirst({
          where: { id: p.id, organizationId: p.organizationId },
          select: { id: true },
        }),
        () => new ProductNotFoundError(),
      );
    }
  }

  async findById(organizationId: OrganizationId, id: ProductId) {
    const row = await this.prisma.canteenProduct.findFirst({
      where: { id, organizationId },
    });
    return row ? toProduct(row) : null;
  }

  async list(organizationId: OrganizationId, scope: CongregationScope) {
    const rows = await this.prisma.canteenProduct.findMany({
      where: { organizationId, ...inScope(scope) },
    });
    // Ordem em português (a do banco depende da collation instalada).
    return byName(rows.map(toProduct));
  }

  countByCategory(organizationId: OrganizationId, categoryId: CategoryId) {
    return this.prisma.canteenProduct.count({
      where: { organizationId, categoryId },
    });
  }
}

function toCategory(row: Prisma.CanteenCategoryGetPayload<object>): Category {
  return Category.restore({
    id: CategoryId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    name: row.name,
    position: row.position,
    version: row.version,
  });
}

export class PrismaCategoryRepository implements CategoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  add(c: Category): Promise<void> {
    return namedWrite(() =>
      this.prisma.canteenCategory.create({
        data: {
          id: c.id,
          organizationId: c.organizationId,
          congregationId: c.congregationId,
          name: c.name,
          nameKey: comparisonKey(c.name),
          position: c.position,
          version: 0,
        },
      }),
    );
  }

  async save(c: Category): Promise<void> {
    let count = 0;
    await namedWrite(async () => {
      ({ count } = await this.prisma.canteenCategory.updateMany({
        where: {
          id: c.id,
          organizationId: c.organizationId,
          version: c.version,
        },
        data: {
          name: c.name,
          nameKey: comparisonKey(c.name),
          position: c.position,
          version: { increment: 1 },
        },
      }));
    });
    if (count === 0) {
      await failedSave(
        this.prisma.canteenCategory.findFirst({
          where: { id: c.id, organizationId: c.organizationId },
          select: { id: true },
        }),
        () => new CategoryNotFoundError(),
      );
    }
  }

  async remove(organizationId: OrganizationId, id: CategoryId): Promise<void> {
    await this.prisma.canteenCategory.deleteMany({
      where: { id, organizationId },
    });
  }

  async findById(organizationId: OrganizationId, id: CategoryId) {
    const row = await this.prisma.canteenCategory.findFirst({
      where: { id, organizationId },
    });
    return row ? toCategory(row) : null;
  }

  async list(organizationId: OrganizationId, scope: CongregationScope) {
    const rows = await this.prisma.canteenCategory.findMany({
      where: { organizationId, ...inScope(scope) },
    });
    // Nome em português primeiro; a ordenação estável por posição o mantém como desempate.
    return byName(rows.map(toCategory)).sort((x, y) => x.position - y.position);
  }
}

function toSupply(row: Prisma.CanteenSupplyGetPayload<object>): Supply {
  return Supply.restore({
    id: SupplyId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    name: row.name,
    unit: row.unit as Unit,
    costCents: row.costCents,
    minimumMilli: row.minimumMilli,
    active: row.active,
    version: row.version,
  });
}

export class PrismaSupplyRepository implements SupplyRepository {
  constructor(private readonly prisma: PrismaService) {}

  add(s: Supply): Promise<void> {
    return namedWrite(() =>
      this.prisma.canteenSupply.create({
        data: {
          id: s.id,
          organizationId: s.organizationId,
          congregationId: s.congregationId,
          name: s.name,
          nameKey: comparisonKey(s.name),
          unit: s.unit,
          costCents: s.costCents,
          minimumMilli: s.minimumMilli,
          active: s.active,
          version: 0,
        },
      }),
    );
  }

  async save(s: Supply): Promise<void> {
    let count = 0;
    await namedWrite(async () => {
      ({ count } = await this.prisma.canteenSupply.updateMany({
        where: {
          id: s.id,
          organizationId: s.organizationId,
          version: s.version,
        },
        data: {
          name: s.name,
          nameKey: comparisonKey(s.name),
          unit: s.unit,
          costCents: s.costCents,
          minimumMilli: s.minimumMilli,
          active: s.active,
          version: { increment: 1 },
        },
      }));
    });
    if (count === 0) {
      await failedSave(
        this.prisma.canteenSupply.findFirst({
          where: { id: s.id, organizationId: s.organizationId },
          select: { id: true },
        }),
        () => new SupplyNotFoundError(),
      );
    }
  }

  async findById(organizationId: OrganizationId, id: SupplyId) {
    const row = await this.prisma.canteenSupply.findFirst({
      where: { id, organizationId },
    });
    return row ? toSupply(row) : null;
  }

  async list(organizationId: OrganizationId, scope: CongregationScope) {
    const rows = await this.prisma.canteenSupply.findMany({
      where: { organizationId, ...inScope(scope) },
    });
    return byName(rows.map(toSupply));
  }
}

function toMovement(
  row: Prisma.CanteenStockMovementGetPayload<object>,
): StockMovement {
  return StockMovement.restore({
    id: StockMovementId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    supplyId: SupplyId.of(row.supplyId),
    reason: row.reason,
    quantityMilli: row.quantityMilli,
    note: row.note,
    date: CalendarDate.fromStoredDate(row.date),
  });
}

export class PrismaStockMovementRepository implements StockMovementRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(m: StockMovement): Promise<void> {
    await this.prisma.canteenStockMovement.create({
      data: {
        id: m.id,
        organizationId: m.organizationId,
        congregationId: m.congregationId,
        supplyId: m.supplyId,
        reason: m.reason,
        quantityMilli: m.quantityMilli,
        note: m.note,
        date: m.date.toDate(),
      },
    });
  }

  async remove(organizationId: OrganizationId, id: StockMovementId) {
    await this.prisma.canteenStockMovement.deleteMany({
      where: { id, organizationId },
    });
  }

  async findById(organizationId: OrganizationId, id: StockMovementId) {
    const row = await this.prisma.canteenStockMovement.findFirst({
      where: { id, organizationId },
    });
    return row ? toMovement(row) : null;
  }

  async list(organizationId: OrganizationId, congregationId: CongregationId) {
    const rows = await this.prisma.canteenStockMovement.findMany({
      where: { organizationId, congregationId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toMovement);
  }
}

function toCustomer(row: Prisma.CanteenCustomerGetPayload<object>): Customer {
  return Customer.restore({
    id: CustomerId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    name: row.name,
    phone: row.phone,
    version: row.version,
  });
}

export class PrismaCustomerRepository implements CustomerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(c: Customer): Promise<void> {
    await this.prisma.canteenCustomer.create({
      data: {
        id: c.id,
        organizationId: c.organizationId,
        congregationId: c.congregationId,
        name: c.name,
        nameKey: comparisonKey(c.name),
        phone: c.phone,
        version: 0,
      },
    });
  }

  async save(c: Customer): Promise<void> {
    const { count } = await this.prisma.canteenCustomer.updateMany({
      where: { id: c.id, organizationId: c.organizationId, version: c.version },
      data: {
        name: c.name,
        nameKey: comparisonKey(c.name),
        phone: c.phone,
        version: { increment: 1 },
      },
    });
    if (count === 0) {
      await failedSave(
        this.prisma.canteenCustomer.findFirst({
          where: { id: c.id, organizationId: c.organizationId },
          select: { id: true },
        }),
        () => new CustomerNotFoundError(),
      );
    }
  }

  async remove(organizationId: OrganizationId, id: CustomerId): Promise<void> {
    await this.prisma.canteenCustomer.deleteMany({
      where: { id, organizationId },
    });
  }

  async findById(organizationId: OrganizationId, id: CustomerId) {
    const row = await this.prisma.canteenCustomer.findFirst({
      where: { id, organizationId },
    });
    return row ? toCustomer(row) : null;
  }

  async search(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    term: string | null,
    limit: number,
  ) {
    const rows = await this.prisma.canteenCustomer.findMany({
      where: {
        organizationId,
        congregationId,
        ...(term === null
          ? {}
          : { nameKey: { contains: comparisonKey(term) } }),
      },
    });
    // Ordem em português (a do banco depende da collation instalada); o corte vem depois da ordem.
    return byName(rows.map(toCustomer)).slice(0, limit);
  }
}
