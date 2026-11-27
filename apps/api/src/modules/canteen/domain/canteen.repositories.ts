import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import type { CashEntry } from './cash.js';
import type { Category, Product, StockMovement, Supply } from './catalog.js';
import type { Customer } from './customers.js';
import type { Order } from './orders.js';
import type {
  CashEntryId,
  CashSessionId,
  CategoryId,
  CustomerId,
  OrderId,
  CreditPaymentId,
  ProductId,
  SaleId,
  StockMovementId,
  SupplyId,
} from './ids.js';
import type { CashSession, CreditPayment, Sale } from './sales.js';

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
  /** Quantos produtos (ativos ou não) estão na categoria: apagar só com zero. */
  countByCategory(
    organizationId: OrganizationId,
    categoryId: CategoryId,
  ): Promise<number>;
}

/**
 * Clientes da Cantina (ADR 0033): sem nome único (homônimos existem). `search` acha por parte do nome, sem caixa nem acento,
 * na congregação, em ordem de nome; `term` null = todos. `save` com versão velha = conflito; inexistente = NotFound.
 */
export interface CustomerRepository {
  add(customer: Customer): Promise<void>;
  save(customer: Customer): Promise<void>;
  remove(organizationId: OrganizationId, id: CustomerId): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: CustomerId,
  ): Promise<Customer | null>;
  search(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    term: string | null,
    limit: number,
  ): Promise<Customer[]>;
}

/** Categorias do cardápio (ADR 0033): as mesmas regras do produto (nome único, versão); `remove` apaga de vez. */
export interface CategoryRepository {
  add(category: Category): Promise<void>;
  save(category: Category): Promise<void>;
  remove(organizationId: OrganizationId, id: CategoryId): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: CategoryId,
  ): Promise<Category | null>;
  /** Na ordem das abas: posição e, no empate, nome. */
  list(
    organizationId: OrganizationId,
    scope: CongregationScope,
  ): Promise<Category[]>;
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

export interface CashSessionRepository {
  /** Um caixa por congregação e por dia: repetido = `CashSessionAlreadyOpenError`. */
  add(session: CashSession): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: CashSessionId,
  ): Promise<CashSession | null>;
  findByDate(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: CalendarDate,
  ): Promise<CashSession | null>;
  /** Grava o fechamento (uma vez): se no banco ele já estava fechado = `RegisterClosedError`; inexistente = NotFound. */
  saveClosing(session: CashSession): Promise<void>;
  /** Os caixas da congregação entre as datas (inclusive), do mais recente para o mais antigo. */
  listByPeriod(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<CashSession[]>;
}

/**
 * Vendas: imutáveis, menos o cancelamento (ADR 0027, item 9). `saveCancellation` grava o cancelamento de quem foi
 * cancelado em memória; se no banco ela já estava cancelada = `AlreadyCancelledError`; inexistente = `SaleNotFoundError`.
 */
export interface SaleRepository {
  add(sale: Sale): Promise<void>;
  saveCancellation(sale: Sale): Promise<void>;
  findById(organizationId: OrganizationId, id: SaleId): Promise<Sale | null>;
  /** As vendas do caixa (válidas e canceladas), na ordem em que foram feitas. */
  listBySession(
    organizationId: OrganizationId,
    sessionId: CashSessionId,
  ): Promise<Sale[]>;
  /**
   * Os fiados (válidos e cancelados) da congregação; `memberId` restringe a um membro. Na ordem em que foram feitos.
   * shortcut: a dívida é somada a partir de TODOS os fiados; guardar o saldo por membro se passar de alguns milhares.
   */
  listCredit(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    memberId: string | null,
  ): Promise<Sale[]>;
  /** As vendas (válidas e canceladas) da congregação com o dia do caixa entre as datas, na ordem em que foram feitas. */
  listByPeriod(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<Sale[]>;
}

/** Recebimentos de fiado: as mesmas regras da venda. */
export interface CreditPaymentRepository {
  add(payment: CreditPayment): Promise<void>;
  saveCancellation(payment: CreditPayment): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: CreditPaymentId,
  ): Promise<CreditPayment | null>;
  listBySession(
    organizationId: OrganizationId,
    sessionId: CashSessionId,
  ): Promise<CreditPayment[]>;
  /** Na ordem em que foram recebidos; `memberId` restringe a um membro. */
  list(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    memberId: string | null,
  ): Promise<CreditPayment[]>;
}

/** O limite do fiado de cada congregação, em centavos. `null` = sem limite (o padrão até alguém definir). */
export interface CreditLimitRepository {
  find(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<number | null>;
  set(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    limitCents: number | null,
  ): Promise<void>;
}

/**
 * Movimentos do caixa (reforço, sangria, despesa): imutáveis, corrigidos por estorno. Um estorno por movimento: um
 * segundo = `CashEntryNotReversibleError` (índice único no banco).
 */
export interface CashEntryRepository {
  add(entry: CashEntry): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: CashEntryId,
  ): Promise<CashEntry | null>;
  /** Algum estorno já aponta para este movimento? */
  isReversed(organizationId: OrganizationId, id: CashEntryId): Promise<boolean>;
  /** Do caixa, na ordem em que foram lançados. */
  listBySession(
    organizationId: OrganizationId,
    sessionId: CashSessionId,
  ): Promise<CashEntry[]>;
}

/** O pedido com a venda que o recebeu (a que vale), ou `null` se ainda está aberto (ADR 0033). */
export interface OrderWithSale {
  order: Order;
  activeSaleId: string | null;
}

/**
 * Pedidos da Cantina (ADR 0033). `add` dá o número (maior + 1 na congregação). "Recebido" não é gravado no pedido: é ter
 * uma venda não cancelada com o `order_id` dele. `save` grava itens, comprador e cancelamento, com versão.
 */
export interface OrderRepository {
  add(order: Order): Promise<void>;
  save(order: Order): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: OrderId,
  ): Promise<OrderWithSale | null>;
  /** Abertos e sem venda valendo, os mais antigos primeiro. */
  listOpen(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<OrderWithSale[]>;
  /** Os recebidos por uma venda valendo daquele dia de caixa. */
  listReceivedOn(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: CalendarDate,
  ): Promise<OrderWithSale[]>;
  countOpen(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<number>;
  /** Algum pedido (de qualquer situação) aponta para este cliente? Então ele se anonimiza em vez de apagar. */
  hasCustomer(
    organizationId: OrganizationId,
    customerId: CustomerId,
  ): Promise<boolean>;
}
