import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type { Product, StockMovement, Supply } from './catalog.js';
import type { ProductId, StockMovementId, SupplyId } from './ids.js';

/** `null` = todas as congregações da igreja; lista vazia = nenhuma. */
export type CongregationScope = readonly CongregationId[] | null;

/**
 * Cardápio e insumos: `add` grava na versão 0 (nome repetido na congregação, sem caixa nem acento = `NameInUseError`);
 * `save` usa travamento otimista (versão velha = `ConcurrencyConflictError`; inexistente = o `NotFound` do tipo).
 */
export interface ProductRepository {
  add(product: Product): Promise<void>;
  save(product: Product): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: ProductId,
  ): Promise<Product | null>;
  /** Em ordem de nome. */
  list(
    organizationId: OrganizationId,
    scope: CongregationScope,
  ): Promise<Product[]>;
}

export interface SupplyRepository {
  add(supply: Supply): Promise<void>;
  save(supply: Supply): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: SupplyId,
  ): Promise<Supply | null>;
  /** Em ordem de nome. */
  list(
    organizationId: OrganizationId,
    scope: CongregationScope,
  ): Promise<Supply[]>;
}

export interface StockMovementRepository {
  add(movement: StockMovement): Promise<void>;
  remove(organizationId: OrganizationId, id: StockMovementId): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: StockMovementId,
  ): Promise<StockMovement | null>;
  /**
   * Os movimentos da congregação, na ordem em que foram lançados.
   * shortcut: o saldo é somado a partir de TODOS os movimentos; guardar um saldo por insumo se passar de alguns milhares.
   */
  list(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<StockMovement[]>;
}
