import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../../shared/domain/text.js';
import { Product, StockMovement, Supply } from '../catalog.js';
import type {
  CongregationScope,
  ProductRepository,
  StockMovementRepository,
  SupplyRepository,
} from '../canteen.repositories.js';
import {
  NameInUseError,
  ProductNotFoundError,
  SupplyNotFoundError,
} from '../errors.js';
import type { ProductId, StockMovementId, SupplyId } from '../ids.js';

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
