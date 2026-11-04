import type { CalendarDate } from '../../../../shared/domain/calendar-date.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../../shared/domain/identifiers.js';
import type {
  CashSessionRepository,
  CreditLimitRepository,
  CreditPaymentRepository,
  SaleRepository,
} from '../canteen.repositories.js';
import {
  AlreadyCancelledError,
  CashSessionAlreadyOpenError,
  CreditPaymentNotFoundError,
  SaleNotFoundError,
} from '../errors.js';
import type { CashSessionId, CreditPaymentId, SaleId } from '../ids.js';
import { type CashSession, CreditPayment, Sale } from '../sales.js';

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
    // Imutável: guardar a própria instância é seguro.
    this.#sessions.push(session);
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: CashSessionId) {
    return Promise.resolve(
      this.#sessions.find(
        (s) => s.id === id && s.organizationId === organizationId,
      ) ?? null,
    );
  }

  findByDate(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: CalendarDate,
  ) {
    return Promise.resolve(
      this.#sessions.find(
        (s) =>
          s.organizationId === organizationId &&
          s.congregationId === congregationId &&
          s.date.equals(date),
      ) ?? null,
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
      }),
    () => new SaleNotFoundError(),
    (s) => s.soldAt,
  );

  add = (sale: Sale) => this.#store.add(sale);
  saveCancellation = (sale: Sale) => this.#store.saveCancellation(sale);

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
