import type { CalendarDate } from '../../../../shared/domain/calendar-date.js';
import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../../shared/domain/identifiers.js';
import type { CashEntry } from '../cash.js';
import type {
  CashEntryRepository,
  CashSessionRepository,
  CreditLimitRepository,
  CreditPaymentRepository,
  OrderRepository,
  OrderWithSale,
  SaleRepository,
} from '../canteen.repositories.js';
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
} from '../errors.js';
import type {
  CashEntryId,
  CashSessionId,
  CreditPaymentId,
  CustomerId,
  OrderId,
  SaleId,
} from '../ids.js';
import { Order } from '../orders.js';
import { CashSession, CreditPayment, Sale } from '../sales.js';

/** O caixa muda ao fechar: o fake guarda cópias, como o banco (fechar o que se leu não fecha o guardado sem salvar). */
const copySession = (s: CashSession) =>
  CashSession.restore({
    id: s.id,
    organizationId: s.organizationId,
    congregationId: s.congregationId,
    date: s.date,
    openingCents: s.openingCents,
    openedBy: s.openedBy,
    closing: s.closing === null ? null : { ...s.closing },
  });

export class InMemoryCashSessionRepository implements CashSessionRepository {
  readonly #sessions: CashSession[] = [];

  add(session: CashSession): Promise<void> {
    const taken = this.#sessions.some(
      (s) =>
        s.organizationId === session.organizationId &&
        s.congregationId === session.congregationId &&
        s.date.equals(session.date),
    );
    if (taken) return Promise.reject(new CashSessionAlreadyOpenError());
    this.#sessions.push(copySession(session));
    return Promise.resolve();
  }

  saveClosing(session: CashSession): Promise<void> {
    const index = this.#sessions.findIndex(
      (s) => s.id === session.id && s.organizationId === session.organizationId,
    );
    const current = this.#sessions[index];
    if (!current) return Promise.reject(new CashSessionNotFoundError());
    if (!current.isOpen) return Promise.reject(new RegisterClosedError());
    this.#sessions[index] = copySession(session);
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: CashSessionId) {
    const found = this.#sessions.find(
      (s) => s.id === id && s.organizationId === organizationId,
    );
    return Promise.resolve(found ? copySession(found) : null);
  }

  findByDate(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: CalendarDate,
  ) {
    const found = this.#sessions.find(
      (s) =>
        s.organizationId === organizationId &&
        s.congregationId === congregationId &&
        s.date.equals(date),
    );
    return Promise.resolve(found ? copySession(found) : null);
  }

  listByPeriod(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    from: CalendarDate,
    to: CalendarDate,
  ) {
    return Promise.resolve(
      this.#sessions
        .filter(
          (s) =>
            s.organizationId === organizationId &&
            s.congregationId === congregationId &&
            !from.isAfter(s.date) &&
            !s.date.isAfter(to),
        )
        .sort((a, b) => b.date.value.localeCompare(a.date.value))
        .map(copySession),
    );
  }
}

export class InMemoryCashEntryRepository implements CashEntryRepository {
  readonly #entries: CashEntry[] = [];

  add(entry: CashEntry): Promise<void> {
    if (
      entry.reversesId !== null &&
      this.#entries.some((e) => e.reversesId === entry.reversesId)
    ) {
      return Promise.reject(new CashEntryNotReversibleError());
    }
    // Imutável: guardar a própria instância é seguro.
    this.#entries.push(entry);
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: CashEntryId) {
    return Promise.resolve(
      this.#entries.find(
        (e) => e.id === id && e.organizationId === organizationId,
      ) ?? null,
    );
  }

  isReversed(organizationId: OrganizationId, id: CashEntryId) {
    return Promise.resolve(
      this.#entries.some(
        (e) => e.reversesId === id && e.organizationId === organizationId,
      ),
    );
  }

  listBySession(organizationId: OrganizationId, sessionId: CashSessionId) {
    return Promise.resolve(
      this.#entries
        .filter(
          (e) =>
            e.organizationId === organizationId && e.sessionId === sessionId,
        )
        .toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    );
  }
}

/** Venda e recebimento mudam só pelo cancelamento: o fake guarda cópias, como o banco. */
interface Cancellable {
  id: string;
  organizationId: OrganizationId;
  cancellation: CreditPayment['cancellation'];
}

class CancellableStore<T extends Cancellable> {
  readonly #items: T[] = [];

  constructor(
    private readonly copy: (item: T, cancellation: T['cancellation']) => T,
    private readonly notFound: () => Error,
    /** A hora em que aconteceu: as listas saem nessa ordem, como no banco. */
    private readonly when: (item: T) => Date,
  ) {}

  add(item: T): Promise<void> {
    this.#items.push(this.copy(item, item.cancellation));
    return Promise.resolve();
  }

  saveCancellation(item: T): Promise<void> {
    const index = this.#items.findIndex(
      (i) => i.id === item.id && i.organizationId === item.organizationId,
    );
    const current = this.#items[index];
    if (!current) return Promise.reject(this.notFound());
    if (current.cancellation !== null) {
      return Promise.reject(new AlreadyCancelledError());
    }
    this.#items[index] = this.copy(item, item.cancellation);
    return Promise.resolve();
  }

  find(predicate: (item: T) => boolean): T[] {
    return this.#items
      .filter(predicate)
      .toSorted((a, b) => this.when(a).getTime() - this.when(b).getTime())
      .map((i) => this.copy(i, i.cancellation));
  }
}

export class InMemorySaleRepository implements SaleRepository {
  readonly #store = new CancellableStore<Sale>(
    (s, cancellation) =>
      Sale.restore({
        id: s.id,
        organizationId: s.organizationId,
        congregationId: s.congregationId,
        sessionId: s.sessionId,
        date: s.date,
        items: s.items.map((i) => ({ ...i })),
        method: s.method,
        memberId: s.memberId,
        soldBy: s.soldBy,
        soldAt: s.soldAt,
        cancellation,
        orderId: s.orderId,
      }),
    () => new SaleNotFoundError(),
    (s) => s.soldAt,
  );

  add = (sale: Sale) => {
    // O índice parcial do banco: no máximo uma venda valendo por pedido.
    const taken =
      sale.orderId !== null &&
      this.#store.find((s) => s.orderId === sale.orderId && s.valid).length > 0;
    return taken
      ? Promise.reject(new OrderAlreadyReceivedError())
      : this.#store.add(sale);
  };
  saveCancellation = (sale: Sale) => this.#store.saveCancellation(sale);
  /** Para o fake de pedidos: a venda valendo de um pedido. */
  activeFor = (orderId: string): Sale | null =>
    this.#store.find((s) => s.orderId === orderId && s.valid)[0] ?? null;

  findById(organizationId: OrganizationId, id: SaleId) {
    return Promise.resolve(
      this.#store.find(
        (s) => s.id === id && s.organizationId === organizationId,
      )[0] ?? null,
    );
  }

  listBySession(organizationId: OrganizationId, sessionId: CashSessionId) {
    return Promise.resolve(
      this.#store.find(
        (s) => s.organizationId === organizationId && s.sessionId === sessionId,
      ),
    );
  }

  listCredit(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    memberId: string | null,
  ) {
    return Promise.resolve(
      this.#store.find(
        (s) =>
          s.organizationId === organizationId &&
          s.congregationId === congregationId &&
          s.method === 'CREDIT' &&
          (memberId === null || s.memberId === memberId),
      ),
    );
  }

  listByPeriod(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    from: CalendarDate,
    to: CalendarDate,
  ) {
    return Promise.resolve(
      this.#store.find(
        (s) =>
          s.organizationId === organizationId &&
          s.congregationId === congregationId &&
          !from.isAfter(s.date) &&
          !s.date.isAfter(to),
      ),
    );
  }
}

export class InMemoryCreditPaymentRepository implements CreditPaymentRepository {
  readonly #store = new CancellableStore<CreditPayment>(
    (p, cancellation) =>
      CreditPayment.restore({
        id: p.id,
        organizationId: p.organizationId,
        congregationId: p.congregationId,
        sessionId: p.sessionId,
        date: p.date,
        memberId: p.memberId,
        amountCents: p.amountCents,
        method: p.method,
        receivedBy: p.receivedBy,
        receivedAt: p.receivedAt,
        cancellation,
      }),
    () => new CreditPaymentNotFoundError(),
    (p) => p.receivedAt,
  );

  add = (payment: CreditPayment) => this.#store.add(payment);
  saveCancellation = (payment: CreditPayment) =>
    this.#store.saveCancellation(payment);

  findById(organizationId: OrganizationId, id: CreditPaymentId) {
    return Promise.resolve(
      this.#store.find(
        (p) => p.id === id && p.organizationId === organizationId,
      )[0] ?? null,
    );
  }

  listBySession(organizationId: OrganizationId, sessionId: CashSessionId) {
    return Promise.resolve(
      this.#store.find(
        (p) => p.organizationId === organizationId && p.sessionId === sessionId,
      ),
    );
  }

  list(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    memberId: string | null,
  ) {
    return Promise.resolve(
      this.#store.find(
        (p) =>
          p.organizationId === organizationId &&
          p.congregationId === congregationId &&
          (memberId === null || p.memberId === memberId),
      ),
    );
  }
}

export class InMemoryCreditLimitRepository implements CreditLimitRepository {
  readonly #limits = new Map<string, number | null>();

  find(organizationId: OrganizationId, congregationId: CongregationId) {
    return Promise.resolve(
      this.#limits.get(`${organizationId}/${congregationId}`) ?? null,
    );
  }

  set(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    limitCents: number | null,
  ) {
    this.#limits.set(`${organizationId}/${congregationId}`, limitCents);
    return Promise.resolve();
  }
}

export class InMemoryOrderRepository implements OrderRepository {
  readonly #items = new Map<string, Order>();

  constructor(private readonly sales: InMemorySaleRepository) {}

  #copy(o: Order, version: number, number = o.number): Order {
    return Order.restore({
      id: o.id,
      organizationId: o.organizationId,
      congregationId: o.congregationId,
      number,
      buyer: { ...o.buyer },
      items: o.items.map((i) => ({ ...i })),
      status: o.status,
      createdBy: o.createdBy,
      createdAt: o.createdAt,
      cancelledBy: o.cancelledBy,
      cancelledAt: o.cancelledAt,
      version,
    });
  }

  #withSale(o: Order): OrderWithSale {
    return {
      order: this.#copy(o, o.version),
      activeSaleId: this.sales.activeFor(o.id)?.id ?? null,
    };
  }

  #of(organizationId: OrganizationId, congregationId: CongregationId) {
    return [...this.#items.values()]
      .filter(
        (o) =>
          o.organizationId === organizationId &&
          o.congregationId === congregationId,
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  add(order: Order): Promise<void> {
    const number =
      this.#of(order.organizationId, order.congregationId).reduce(
        (max, o) => Math.max(max, o.number),
        0,
      ) + 1;
    this.#items.set(order.id, this.#copy(order, 0, number));
    return Promise.resolve();
  }

  save(order: Order): Promise<void> {
    const current = this.#items.get(order.id);
    if (!current || current.organizationId !== order.organizationId) {
      return Promise.reject(new OrderNotFoundError());
    }
    if (current.version !== order.version) {
      return Promise.reject(new ConcurrencyConflictError());
    }
    this.#items.set(
      order.id,
      this.#copy(order, order.version + 1, current.number),
    );
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: OrderId) {
    const o = this.#items.get(id);
    return Promise.resolve(
      o?.organizationId === organizationId ? this.#withSale(o) : null,
    );
  }

  listOpen(organizationId: OrganizationId, congregationId: CongregationId) {
    return Promise.resolve(
      this.#of(organizationId, congregationId)
        .filter((o) => o.status === 'OPEN' && !this.sales.activeFor(o.id))
        .map((o) => this.#withSale(o)),
    );
  }

  listReceivedOn(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: CalendarDate,
  ) {
    return Promise.resolve(
      this.#of(organizationId, congregationId)
        .filter((o) => this.sales.activeFor(o.id)?.date.value === date.value)
        .map((o) => this.#withSale(o)),
    );
  }

  hasCustomer(organizationId: OrganizationId, customerId: CustomerId) {
    return Promise.resolve(
      [...this.#items.values()].some(
        (o) =>
          o.organizationId === organizationId &&
          o.buyer.kind === 'customer' &&
          o.buyer.customerId === customerId,
      ),
    );
  }

  async countOpen(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ) {
    return (await this.listOpen(organizationId, congregationId)).length;
  }
}
