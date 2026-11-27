import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  ActorId,
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { collapseWhitespace } from '../../../shared/domain/text.js';
import { MAX_PRICE_CENTS } from './catalog.js';
import {
  AlreadyCancelledError,
  CreditRefusedError,
  RegisterClosedError,
} from './errors.js';
import type {
  CashSessionId,
  CreditPaymentId,
  OrderId,
  ProductId,
  SaleId,
} from './ids.js';

export const PAYMENT_METHODS = ['CASH', 'PIX', 'CARD', 'CREDIT'] as const;
/** Como a venda foi paga; `CREDIT` é o fiado (a prazo). */
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/** Como um fiado é recebido: tudo, menos fiado. */
export type ReceiptMethod = Exclude<PaymentMethod, 'CREDIT'>;

/** Itens diferentes numa venda e quantidade de cada um: só barram digitação absurda. */
export const MAX_SALE_ITEMS = 50;
export const MAX_ITEM_QUANTITY = 99;
/** Regra da igreja (ADR 0027, item 4): dívida em aberto há MAIS de 30 dias recusa fiado novo. */
export const CREDIT_OVERDUE_DAYS = 30;

const DAY_MS = 86_400_000;

/** Dias de `from` até `to` (negativo se `to` vem antes). Datas sem fuso: a conta em UTC é exata. */
export function daysBetween(from: CalendarDate, to: CalendarDate): number {
  return Math.round((to.toDate().getTime() - from.toDate().getTime()) / DAY_MS);
}

const brl = (cents: number) =>
  `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;
const br = (date: CalendarDate) => date.value.split('-').reverse().join('/');

function amount(raw: number, field: string, min: number, max: number): number {
  if (!Number.isInteger(raw) || raw < min || raw > max) {
    throw new ValidationError(field, 'Valor inválido.');
  }
  return raw;
}

/** Quem cancelou, quando e por quê. Preenchido UMA vez; o banco recusa mudar depois (ADR 0027, item 9). */
export interface Cancellation {
  at: Date;
  by: ActorId;
  reason: string;
}

function cancellation(input: Cancellation): Cancellation {
  const reason = collapseWhitespace(input.reason);
  if (reason.length < 3 || reason.length > 200) {
    throw new ValidationError(
      'reason',
      'Diga o motivo do cancelamento (de 3 a 200 caracteres).',
    );
  }
  return { at: input.at, by: input.by, reason };
}

/**
 * O caixa de um dia numa congregação (CAN-05): aberto com o troco que já está na gaveta. A data vem do celular (o dia
 * local); o servidor só aceita hoje ou ontem em UTC, porque o Brasil está atrás do UTC (ADR 0027, item 9).
 */
export class CashSession {
  #closing: Closing | null;

  private constructor(
    readonly id: CashSessionId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly date: CalendarDate,
    readonly openingCents: number,
    readonly openedBy: ActorId,
    closing: Closing | null,
  ) {
    this.#closing = closing;
  }

  get closing(): Closing | null {
    return this.#closing;
  }

  get isOpen(): boolean {
    return this.#closing === null;
  }

  /** Fechado, nada mais entra nem sai deste caixa (ADR 0027, item 10). */
  assertOpen(): void {
    if (this.#closing !== null) throw new RegisterClosedError();
  }

  /**
   * Fecha o caixa com o dinheiro contado na gaveta. O esperado é calculado por quem chama (`expectedCash`) e fica gravado:
   * é o que o caixa dizia naquele momento. Uma vez só.
   */
  close(input: {
    at: Date;
    by: ActorId;
    countedCents: number;
    expectedCents: number;
    note: string;
  }): void {
    this.assertOpen();
    const note = collapseWhitespace(input.note);
    if (note.length > 300) {
      throw new ValidationError('note', 'Observação longa demais (até 300).');
    }
    this.#closing = {
      at: input.at,
      by: input.by,
      countedCents: amount(
        input.countedCents,
        'countedCents',
        0,
        MAX_PRICE_CENTS * 10,
      ),
      expectedCents: input.expectedCents,
      note: note === '' ? null : note,
    };
  }

  static open(input: {
    id: CashSessionId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    date: CalendarDate;
    openingCents: number;
    openedBy: ActorId;
    /** O dia de hoje em UTC, do relógio do servidor. */
    todayUtc: CalendarDate;
  }): CashSession {
    const offset = daysBetween(input.date, input.todayUtc);
    if (offset < 0 || offset > 1) {
      throw new ValidationError(
        'date',
        'O caixa só abre no dia de hoje. Confira a data do celular.',
      );
    }
    return new CashSession(
      input.id,
      input.organizationId,
      input.congregationId,
      input.date,
      amount(input.openingCents, 'openingCents', 0, MAX_PRICE_CENTS),
      input.openedBy,
      null,
    );
  }

  static restore(input: {
    id: CashSessionId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    date: CalendarDate;
    openingCents: number;
    openedBy: ActorId;
    closing?: Closing | null;
  }): CashSession {
    return new CashSession(
      input.id,
      input.organizationId,
      input.congregationId,
      input.date,
      input.openingCents,
      input.openedBy,
      input.closing ?? null,
    );
  }
}

/** O fechamento: quando, quem, o esperado na gaveta naquele momento, o contado e a observação. */
export interface Closing {
  at: Date;
  by: ActorId;
  expectedCents: number;
  countedCents: number;
  note: string | null;
}

export interface SaleItem {
  productId: ProductId;
  quantity: number;
  /** O preço do cardápio NO MOMENTO da venda (o cardápio muda; a venda, não). */
  unitPriceCents: number;
}

/**
 * Os itens de uma venda ou de um pedido (ADR 0033): de 1 a 50, cada produto uma vez (com a quantidade), quantidade de 1 a 99
 * e preço maior que zero.
 */
export function validItems(raw: readonly SaleItem[]): SaleItem[] {
  if (raw.length < 1 || raw.length > MAX_SALE_ITEMS) {
    throw new ValidationError('items', 'Escolha ao menos um produto.');
  }
  if (new Set(raw.map((i) => i.productId)).size !== raw.length) {
    throw new ValidationError(
      'items',
      'Cada produto entra uma vez, com a quantidade.',
    );
  }
  return raw.map((item) => ({
    productId: item.productId,
    quantity: amount(item.quantity, 'quantity', 1, MAX_ITEM_QUANTITY),
    unitPriceCents: amount(
      item.unitPriceCents,
      'unitPriceCents',
      1,
      MAX_PRICE_CENTS,
    ),
  }));
}

/**
 * Venda do caixa rápido (CAN-06 a CAN-08). Nunca muda: errou, cancela com motivo e ela sai das contas, mas fica no
 * histórico. Fiado exige o membro; à vista é "cliente geral".
 */
export class Sale {
  #cancellation: Cancellation | null;

  private constructor(
    readonly id: SaleId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly sessionId: CashSessionId,
    /** O dia do caixa: é ele que conta para a regra do mês, não a hora do servidor. */
    readonly date: CalendarDate,
    readonly items: readonly SaleItem[],
    readonly method: PaymentMethod,
    readonly memberId: string | null,
    readonly soldBy: ActorId,
    readonly soldAt: Date,
    cancelled: Cancellation | null,
    readonly orderId: OrderId | null = null,
  ) {
    this.#cancellation = cancelled;
  }

  static create(input: {
    id: SaleId;
    session: CashSession;
    items: readonly SaleItem[];
    method: PaymentMethod;
    memberId: string | null;
    soldBy: ActorId;
    soldAt: Date;
    /** O pedido que esta venda recebe (ADR 0033); a venda rápida não tem. */
    orderId?: OrderId | null;
  }): Sale {
    const items = validItems(input.items);
    if (input.method === 'CREDIT' && input.memberId === null) {
      throw new ValidationError('memberId', 'Fiado exige o membro.');
    }
    if (input.method !== 'CREDIT' && input.memberId !== null) {
      throw new ValidationError(
        'memberId',
        'Só o fiado leva o membro; à vista é cliente geral.',
      );
    }
    return new Sale(
      input.id,
      input.session.organizationId,
      input.session.congregationId,
      input.session.id,
      input.session.date,
      items,
      input.method,
      input.memberId,
      input.soldBy,
      input.soldAt,
      null,
      input.orderId ?? null,
    );
  }

  static restore(input: {
    id: SaleId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    sessionId: CashSessionId;
    date: CalendarDate;
    items: readonly SaleItem[];
    method: PaymentMethod;
    memberId: string | null;
    soldBy: ActorId;
    soldAt: Date;
    cancellation: Cancellation | null;
    orderId?: OrderId | null;
  }): Sale {
    return new Sale(
      input.id,
      input.organizationId,
      input.congregationId,
      input.sessionId,
      input.date,
      input.items,
      input.method,
      input.memberId,
      input.soldBy,
      input.soldAt,
      input.cancellation,
      input.orderId ?? null,
    );
  }

  get totalCents(): number {
    return this.items.reduce(
      (sum, i) => sum + i.quantity * i.unitPriceCents,
      0,
    );
  }

  get cancellation(): Cancellation | null {
    return this.#cancellation;
  }

  get valid(): boolean {
    return this.#cancellation === null;
  }

  cancel(input: Cancellation): void {
    if (this.#cancellation !== null) throw new AlreadyCancelledError();
    this.#cancellation = cancellation(input);
  }
}

/** Recebimento de fiado (CAN-09): abate a dívida do membro, da pendência mais antiga para a mais nova. */
export class CreditPayment {
  #cancellation: Cancellation | null;

  private constructor(
    readonly id: CreditPaymentId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly sessionId: CashSessionId,
    readonly date: CalendarDate,
    readonly memberId: string,
    readonly amountCents: number,
    readonly method: ReceiptMethod,
    readonly receivedBy: ActorId,
    readonly receivedAt: Date,
    cancelled: Cancellation | null,
  ) {
    this.#cancellation = cancelled;
  }

  static receive(input: {
    id: CreditPaymentId;
    session: CashSession;
    memberId: string;
    amountCents: number;
    method: ReceiptMethod;
    receivedBy: ActorId;
    receivedAt: Date;
  }): CreditPayment {
    return new CreditPayment(
      input.id,
      input.session.organizationId,
      input.session.congregationId,
      input.session.id,
      input.session.date,
      input.memberId,
      amount(input.amountCents, 'amountCents', 1, MAX_PRICE_CENTS * 10),
      input.method,
      input.receivedBy,
      input.receivedAt,
      null,
    );
  }

  static restore(input: {
    id: CreditPaymentId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    sessionId: CashSessionId;
    date: CalendarDate;
    memberId: string;
    amountCents: number;
    method: ReceiptMethod;
    receivedBy: ActorId;
    receivedAt: Date;
    cancellation: Cancellation | null;
  }): CreditPayment {
    return new CreditPayment(
      input.id,
      input.organizationId,
      input.congregationId,
      input.sessionId,
      input.date,
      input.memberId,
      input.amountCents,
      input.method,
      input.receivedBy,
      input.receivedAt,
      input.cancellation,
    );
  }

  get cancellation(): Cancellation | null {
    return this.#cancellation;
  }

  get valid(): boolean {
    return this.#cancellation === null;
  }

  cancel(input: Cancellation): void {
    if (this.#cancellation !== null) throw new AlreadyCancelledError();
    this.#cancellation = cancellation(input);
  }
}

export interface CreditStatus {
  debtCents: number;
  /** A data do fiado mais antigo ainda não quitado; `null` = nada em aberto. */
  oldestOpenDate: CalendarDate | null;
}

/**
 * A situação de UM membro: fiados válidos menos recebimentos válidos. O total recebido quita os fiados do mais antigo para
 * o mais novo; o primeiro que sobra em aberto dá a data da pendência mais antiga (ADR 0027, item 9).
 */
export function creditStatus(
  sales: readonly Sale[],
  payments: readonly CreditPayment[],
): CreditStatus {
  const credits = sales
    .filter((s) => s.valid && s.method === 'CREDIT')
    .toSorted(
      (a, b) =>
        a.date.value.localeCompare(b.date.value) ||
        a.soldAt.getTime() - b.soldAt.getTime(),
    );
  const received = payments
    .filter((p) => p.valid)
    .reduce((sum, p) => sum + p.amountCents, 0);
  let paid = received;
  const owed = credits.reduce((sum, s) => sum + s.totalCents, 0);
  let oldestOpenDate: CalendarDate | null = null;
  for (const sale of credits) {
    if (paid >= sale.totalCents) {
      paid -= sale.totalCents;
      continue;
    }
    oldestOpenDate = sale.date;
    break;
  }
  return { debtCents: Math.max(0, owed - received), oldestOpenDate };
}

/**
 * Recusa o fiado novo (ADR 0027, item 4): dívida em aberto há mais de 30 dias na data da venda, ou o limite em valor da
 * congregação (`null` = sem limite; zero = fiado desligado). A mensagem diz o porquê, para o caixa explicar ao membro.
 */
export function assertCreditAllowed(input: {
  status: CreditStatus;
  limitCents: number | null;
  totalCents: number;
  date: CalendarDate;
}): void {
  const { status, limitCents } = input;
  if (
    status.oldestOpenDate !== null &&
    daysBetween(status.oldestOpenDate, input.date) > CREDIT_OVERDUE_DAYS
  ) {
    throw new CreditRefusedError(
      `Fiado recusado: há dívida de ${brl(status.debtCents)} em aberto desde ${br(status.oldestOpenDate)}, mais de um mês. Receba antes de vender fiado.`,
    );
  }
  if (limitCents === 0) {
    throw new CreditRefusedError(
      'O fiado está desligado na Cantina desta congregação.',
    );
  }
  if (limitCents !== null && status.debtCents + input.totalCents > limitCents) {
    throw new CreditRefusedError(
      `Fiado recusado: a dívida passaria do limite de ${brl(limitCents)} (hoje é ${brl(status.debtCents)}).`,
    );
  }
}
