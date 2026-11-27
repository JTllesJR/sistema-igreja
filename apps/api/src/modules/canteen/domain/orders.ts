import type {
  ActorId,
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { itemName } from './catalog.js';
import { OrderAlreadyReceivedError, OrderCancelledError } from './errors.js';
import type { CustomerId, OrderId } from './ids.js';
import { type SaleItem, validItems } from './sales.js';

/** Quem compra (ADR 0033): um membro, um cliente da Cantina ou só um nome digitado (não salvo). */
export type Buyer =
  | { kind: 'member'; memberId: string }
  | { kind: 'customer'; customerId: CustomerId }
  | { kind: 'name'; name: string };

export type OrderStatus = 'OPEN' | 'CANCELLED';

function buyer(raw: Buyer): Buyer {
  return raw.kind === 'name' ? { kind: 'name', name: itemName(raw.name) } : raw;
}

/**
 * Pedido da Cantina (ADR 0033): os itens e quem compra, antes de virar dinheiro. Muda à vontade enquanto aberto (não é
 * lançamento financeiro); "recebido" não é guardado aqui: é ter uma venda valendo com o `order_id` dele (ver
 * `assertReceivable`). Os itens guardam o preço do cardápio de quando entraram.
 */
export class Order {
  #buyer: Buyer;
  #items: readonly SaleItem[];
  #status: OrderStatus;
  #cancelledBy: ActorId | null;
  #cancelledAt: Date | null;

  private constructor(
    readonly id: OrderId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly number: number,
    buyer: Buyer,
    items: readonly SaleItem[],
    status: OrderStatus,
    readonly createdBy: ActorId,
    readonly createdAt: Date,
    cancelledBy: ActorId | null,
    cancelledAt: Date | null,
    readonly version: number,
  ) {
    this.#buyer = buyer;
    this.#items = items;
    this.#status = status;
    this.#cancelledBy = cancelledBy;
    this.#cancelledAt = cancelledAt;
  }

  static create(input: {
    id: OrderId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    /** Provisório: o repositório dá o número de verdade ao gravar (maior + 1 na congregação). */
    number: number;
    buyer: Buyer;
    items: readonly SaleItem[];
    createdBy: ActorId;
    createdAt: Date;
  }): Order {
    return new Order(
      input.id,
      input.organizationId,
      input.congregationId,
      input.number,
      buyer(input.buyer),
      validItems(input.items),
      'OPEN',
      input.createdBy,
      input.createdAt,
      null,
      null,
      0,
    );
  }

  static restore(input: {
    id: OrderId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    number: number;
    buyer: Buyer;
    items: readonly SaleItem[];
    status: OrderStatus;
    createdBy: ActorId;
    createdAt: Date;
    cancelledBy: ActorId | null;
    cancelledAt: Date | null;
    version: number;
  }): Order {
    return new Order(
      input.id,
      input.organizationId,
      input.congregationId,
      input.number,
      input.buyer,
      input.items,
      input.status,
      input.createdBy,
      input.createdAt,
      input.cancelledBy,
      input.cancelledAt,
      input.version,
    );
  }

  get buyer(): Buyer {
    return this.#buyer;
  }
  get items(): readonly SaleItem[] {
    return this.#items;
  }
  get status(): OrderStatus {
    return this.#status;
  }
  get cancelledBy(): ActorId | null {
    return this.#cancelledBy;
  }
  get cancelledAt(): Date | null {
    return this.#cancelledAt;
  }
  get totalCents(): number {
    return this.#items.reduce(
      (sum, i) => sum + i.quantity * i.unitPriceCents,
      0,
    );
  }

  changeItems(items: readonly SaleItem[]): void {
    this.#open();
    this.#items = validItems(items);
  }

  changeBuyer(next: Buyer): void {
    this.#open();
    this.#buyer = buyer(next);
  }

  cancel(by: ActorId, at: Date): void {
    this.#open();
    this.#status = 'CANCELLED';
    this.#cancelledBy = by;
    this.#cancelledAt = at;
  }

  #open(): void {
    if (this.#status === 'CANCELLED') throw new OrderCancelledError();
  }
}

/** Recebe (ou muda) só o pedido aberto e ainda sem venda valendo. `activeSaleId` vem da junção com as vendas. */
export function assertReceivable(
  order: Order,
  activeSaleId: string | null,
): void {
  if (order.status === 'CANCELLED') throw new OrderCancelledError();
  if (activeSaleId !== null) throw new OrderAlreadyReceivedError();
}
