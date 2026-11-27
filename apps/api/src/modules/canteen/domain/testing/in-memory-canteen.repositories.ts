import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../../shared/domain/text.js';
import { Category, Product, StockMovement, Supply } from '../catalog.js';
import { Customer } from '../customers.js';
import type {
  CategoryRepository,
  CustomerRepository,
  CongregationScope,
  ProductRepository,
  StockMovementRepository,
  SupplyRepository,
} from '../canteen.repositories.js';
import {
  CategoryNotFoundError,
  CustomerNotFoundError,
  NameInUseError,
  ProductNotFoundError,
  SupplyNotFoundError,
} from '../errors.js';
import type {
  CategoryId,
  CustomerId,
  ProductId,
  StockMovementId,
  SupplyId,
} from '../ids.js';

interface Named {
  id: string;
  organizationId: OrganizationId;
  congregationId: CongregationId;
  name: string;
  version: number;
}

/**
 * Guarda cópias (alterar o que se leu não muda o guardado sem `save`, como no banco), aplica o travamento otimista e o
 * nome único por congregação (sem caixa nem acento). `copy` recria o item na versão dada.
 */
class NamedStore<T extends Named> {
  readonly #items = new Map<string, T>();

  constructor(
    private readonly copy: (item: T, version: number) => T,
    private readonly notFound: () => Error,
  ) {}

  #nameTaken(item: T): boolean {
    return [...this.#items.values()].some(
      (other) =>
        other.id !== item.id &&
        other.organizationId === item.organizationId &&
        other.congregationId === item.congregationId &&
        comparisonKey(other.name) === comparisonKey(item.name),
    );
  }

  add(item: T): Promise<void> {
    if (this.#nameTaken(item)) return Promise.reject(new NameInUseError());
    this.#items.set(item.id, this.copy(item, 0));
    return Promise.resolve();
  }

  save(item: T): Promise<void> {
    const current = this.#items.get(item.id);
    if (!current || current.organizationId !== item.organizationId) {
      return Promise.reject(this.notFound());
    }
    if (current.version !== item.version) {
      return Promise.reject(new ConcurrencyConflictError());
    }
    if (this.#nameTaken(item)) return Promise.reject(new NameInUseError());
    this.#items.set(item.id, this.copy(item, item.version + 1));
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: string): Promise<T | null> {
    const current = this.#items.get(id);
    return Promise.resolve(
      current?.organizationId === organizationId
        ? this.copy(current, current.version)
        : null,
    );
  }

  remove(organizationId: OrganizationId, id: string): void {
    if (this.#items.get(id)?.organizationId === organizationId) {
      this.#items.delete(id);
    }
  }

  all(): T[] {
    return [...this.#items.values()];
  }

  list(organizationId: OrganizationId, scope: CongregationScope): Promise<T[]> {
    return Promise.resolve(
      [...this.#items.values()]
        .filter(
          (i) =>
            i.organizationId === organizationId &&
            (scope === null || scope.includes(i.congregationId)),
        )
        .map((i) => this.copy(i, i.version))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    );
  }
}

export class InMemoryProductRepository implements ProductRepository {
  readonly #store = new NamedStore<Product>(
    (p, version) =>
      Product.restore({
        id: p.id,
        organizationId: p.organizationId,
        congregationId: p.congregationId,
        name: p.name,
        priceCents: p.priceCents,
        active: p.active,
        categoryId: p.categoryId,
        photoId: p.photoId,
        version,
      }),
    () => new ProductNotFoundError(),
  );
  add = (p: Product) => this.#store.add(p);
  save = (p: Product) => this.#store.save(p);
  findById = (org: OrganizationId, id: ProductId) =>
    this.#store.findById(org, id);
  list = (org: OrganizationId, scope: CongregationScope) =>
    this.#store.list(org, scope);
  countByCategory = (org: OrganizationId, categoryId: CategoryId) =>
    Promise.resolve(
      this.#store
        .all()
        .filter((p) => p.organizationId === org && p.categoryId === categoryId)
        .length,
    );
}

export class InMemoryCategoryRepository implements CategoryRepository {
  readonly #store = new NamedStore<Category>(
    (c, version) =>
      Category.restore({
        id: c.id,
        organizationId: c.organizationId,
        congregationId: c.congregationId,
        name: c.name,
        position: c.position,
        version,
      }),
    () => new CategoryNotFoundError(),
  );
  add = (c: Category) => this.#store.add(c);
  save = (c: Category) => this.#store.save(c);
  remove = (org: OrganizationId, id: CategoryId) => {
    this.#store.remove(org, id);
    return Promise.resolve();
  };
  findById = (org: OrganizationId, id: CategoryId) =>
    this.#store.findById(org, id);
  // A lista do store já vem por nome; a ordenação estável por posição mantém o nome como desempate.
  list = async (org: OrganizationId, scope: CongregationScope) =>
    (await this.#store.list(org, scope)).sort(
      (a, b) => a.position - b.position,
    );
}

export class InMemorySupplyRepository implements SupplyRepository {
  readonly #store = new NamedStore<Supply>(
    (s, version) =>
      Supply.restore({
        id: s.id,
        organizationId: s.organizationId,
        congregationId: s.congregationId,
        name: s.name,
        unit: s.unit,
        costCents: s.costCents,
        minimumMilli: s.minimumMilli,
        active: s.active,
        version,
      }),
    () => new SupplyNotFoundError(),
  );
  add = (s: Supply) => this.#store.add(s);
  save = (s: Supply) => this.#store.save(s);
  findById = (org: OrganizationId, id: SupplyId) =>
    this.#store.findById(org, id);
  list = (org: OrganizationId, scope: CongregationScope) =>
    this.#store.list(org, scope);
}

export class InMemoryStockMovementRepository implements StockMovementRepository {
  #movements: StockMovement[] = [];

  add(movement: StockMovement): Promise<void> {
    // Imutável: guardar a própria instância é seguro (não tem método que a altere).
    this.#movements.push(movement);
    return Promise.resolve();
  }

  remove(organizationId: OrganizationId, id: StockMovementId): Promise<void> {
    this.#movements = this.#movements.filter(
      (m) => !(m.id === id && m.organizationId === organizationId),
    );
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: StockMovementId) {
    return Promise.resolve(
      this.#movements.find(
        (m) => m.id === id && m.organizationId === organizationId,
      ) ?? null,
    );
  }

  list(organizationId: OrganizationId, congregationId: CongregationId) {
    return Promise.resolve(
      this.#movements.filter(
        (m) =>
          m.organizationId === organizationId &&
          m.congregationId === congregationId,
      ),
    );
  }
}

export class InMemoryCustomerRepository implements CustomerRepository {
  readonly #items = new Map<string, Customer>();
  readonly #copy = (c: Customer, version: number) =>
    Customer.restore({
      id: c.id,
      organizationId: c.organizationId,
      congregationId: c.congregationId,
      name: c.name,
      phone: c.phone,
      version,
    });

  add(c: Customer): Promise<void> {
    this.#items.set(c.id, this.#copy(c, 0));
    return Promise.resolve();
  }

  save(c: Customer): Promise<void> {
    const current = this.#items.get(c.id);
    if (!current || current.organizationId !== c.organizationId) {
      return Promise.reject(new CustomerNotFoundError());
    }
    if (current.version !== c.version) {
      return Promise.reject(new ConcurrencyConflictError());
    }
    this.#items.set(c.id, this.#copy(c, c.version + 1));
    return Promise.resolve();
  }

  remove(organizationId: OrganizationId, id: CustomerId): Promise<void> {
    if (this.#items.get(id)?.organizationId === organizationId) {
      this.#items.delete(id);
    }
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: CustomerId) {
    const c = this.#items.get(id);
    return Promise.resolve(
      c?.organizationId === organizationId ? this.#copy(c, c.version) : null,
    );
  }

  search(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    term: string | null,
    limit: number,
  ) {
    const wanted = term === null ? '' : comparisonKey(term);
    return Promise.resolve(
      [...this.#items.values()]
        .filter(
          (c) =>
            c.organizationId === organizationId &&
            c.congregationId === congregationId &&
            comparisonKey(c.name).includes(wanted),
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .slice(0, limit)
        .map((c) => this.#copy(c, c.version)),
    );
  }
}
