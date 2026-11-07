import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  ActorId,
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { collapseWhitespace } from '../../../shared/domain/text.js';
import { MAX_PRICE_CENTS } from './catalog.js';
import { CashEntryNotReversibleError } from './errors.js';
import type { CashEntryId, CashSessionId, ProductId } from './ids.js';
import type {
  CashSession,
  CreditPayment,
  PaymentMethod,
  ReceiptMethod,
  Sale,
} from './sales.js';

export const CASH_ENTRY_KINDS = ['SUPPLY', 'WITHDRAWAL', 'EXPENSE'] as const;
/** Reforço (pôr troco), sangria (tirar da gaveta) e despesa (ADR 0027, item 10). */
export type CashEntryKind = (typeof CASH_ENTRY_KINDS)[number];

function description(raw: string): string {
  const value = collapseWhitespace(raw);
  if (value.length < 3 || value.length > 200) {
    throw new ValidationError(
      'description',
      'Diga o motivo (de 3 a 200 caracteres).',
    );
  }
  return value;
}

/**
 * Movimento do caixa num caixa aberto. Nunca muda nem se apaga: errou, estorna (um movimento novo, de efeito contrário,
 * que aponta para o original). Reforço e sangria são sempre em dinheiro; a despesa pode ser em dinheiro, PIX ou cartão.
 */
export class CashEntry {
  private constructor(
    readonly id: CashEntryId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly sessionId: CashSessionId,
    readonly kind: CashEntryKind,
    readonly method: ReceiptMethod,
    readonly amountCents: number,
    readonly description: string,
    /** O movimento que este estorna; `null` se não é estorno. */
    readonly reversesId: CashEntryId | null,
    readonly createdBy: ActorId,
    readonly createdAt: Date,
  ) {}

  static record(input: {
    id: CashEntryId;
    session: CashSession;
    kind: CashEntryKind;
    method: ReceiptMethod;
    amountCents: number;
    description: string;
    by: ActorId;
    at: Date;
  }): CashEntry {
    input.session.assertOpen();
    if (input.kind !== 'EXPENSE' && input.method !== 'CASH') {
      throw new ValidationError(
        'method',
        'Reforço e sangria são sempre em dinheiro.',
      );
    }
    if (
      !Number.isInteger(input.amountCents) ||
      input.amountCents < 1 ||
      input.amountCents > MAX_PRICE_CENTS * 10
    ) {
      throw new ValidationError('amountCents', 'Informe o valor.');
    }
    return new CashEntry(
      input.id,
      input.session.organizationId,
      input.session.congregationId,
      input.session.id,
      input.kind,
      input.method,
      input.amountCents,
      description(input.description),
      null,
      input.by,
      input.at,
    );
  }

  static restore(input: {
    id: CashEntryId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    sessionId: CashSessionId;
    kind: CashEntryKind;
    method: ReceiptMethod;
    amountCents: number;
    description: string;
    reversesId: CashEntryId | null;
    createdBy: ActorId;
    createdAt: Date;
  }): CashEntry {
    return new CashEntry(
      input.id,
      input.organizationId,
      input.congregationId,
      input.sessionId,
      input.kind,
      input.method,
      input.amountCents,
      input.description,
      input.reversesId,
      input.createdBy,
      input.createdAt,
    );
  }

  /** Quanto muda o dinheiro da GAVETA: reforço soma; sangria e despesa em dinheiro tiram; estorno desfaz. */
  get drawerCents(): number {
    if (this.method !== 'CASH') return 0;
    const sign = this.kind === 'SUPPLY' ? 1 : -1;
    return sign * this.amountCents * (this.reversesId === null ? 1 : -1);
  }

  /** O estorno deste movimento, no caixa (aberto) informado. `alreadyReversed`: outro estorno já aponta para ele. */
  reverse(input: {
    id: CashEntryId;
    session: CashSession;
    reason: string;
    by: ActorId;
    at: Date;
    alreadyReversed: boolean;
  }): CashEntry {
    if (this.reversesId !== null || input.alreadyReversed) {
      throw new CashEntryNotReversibleError();
    }
    input.session.assertOpen();
    return new CashEntry(
      input.id,
      this.organizationId,
      this.congregationId,
      input.session.id,
      this.kind,
      this.method,
      this.amountCents,
      description(`Estorno: ${input.reason}`),
      this.id,
      input.by,
      input.at,
    );
  }
}

/**
 * O dinheiro que deve estar na gaveta (ADR 0027, item 3): troco inicial + vendas e recebimentos de fiado em dinheiro
 * (válidos) + reforços − sangrias − despesas em dinheiro (com os estornos já descontados).
 */
export function expectedCash(input: {
  session: CashSession;
  sales: readonly Sale[];
  payments: readonly CreditPayment[];
  entries: readonly CashEntry[];
}): number {
  const cashSales = input.sales
    .filter((s) => s.valid && s.method === 'CASH')
    .reduce((sum, s) => sum + s.totalCents, 0);
  const cashReceipts = input.payments
    .filter((p) => p.valid && p.method === 'CASH')
    .reduce((sum, p) => sum + p.amountCents, 0);
  const movements = input.entries.reduce((sum, e) => sum + e.drawerCents, 0);
  return input.session.openingCents + cashSales + cashReceipts + movements;
}

/** Totais de um caixa por tipo de movimento (já com os estornos descontados), sem distinguir a forma. */
export function entryTotals(
  entries: readonly CashEntry[],
): Record<CashEntryKind, number> {
  const totals: Record<CashEntryKind, number> = {
    SUPPLY: 0,
    WITHDRAWAL: 0,
    EXPENSE: 0,
  };
  for (const e of entries) {
    totals[e.kind] += e.reversesId === null ? e.amountCents : -e.amountCents;
  }
  return totals;
}

// --- Relatório de vendas (CAN-R) ---------------------------------------------------------------------------------------

/** A igreja está num fuso só (ADR 0027, item 10): a hora de mais venda é a de Brasília. */
const REPORT_TIME_ZONE = 'America/Sao_Paulo';
const hourIn = new Intl.DateTimeFormat('en-US', {
  timeZone: REPORT_TIME_ZONE,
  hour: '2-digit',
  hourCycle: 'h23',
});

export interface SalesReport {
  byMethod: Record<PaymentMethod, { count: number; totalCents: number }>;
  byDay: { date: string; count: number; totalCents: number }[];
  byProduct: {
    productId: ProductId;
    quantity: number;
    totalCents: number;
    /** A hora cheia (0 a 23, em Brasília) em que o produto mais vendeu, em quantidade. */
    peakHour: number;
  }[];
  cancelled: { count: number; totalCents: number };
}

/**
 * Soma as vendas de um período: canceladas à parte (não entram nos totais). Por dia em ordem de data; por produto do que
 * mais rendeu para o que menos rendeu. Empate de hora de pico fica com a mais cedo.
 */
export function salesReport(sales: readonly Sale[]): SalesReport {
  const report: SalesReport = {
    byMethod: {
      CASH: { count: 0, totalCents: 0 },
      PIX: { count: 0, totalCents: 0 },
      CARD: { count: 0, totalCents: 0 },
      CREDIT: { count: 0, totalCents: 0 },
    },
    byDay: [],
    byProduct: [],
    cancelled: { count: 0, totalCents: 0 },
  };
  const days = new Map<string, { count: number; totalCents: number }>();
  const products = new Map<
    ProductId,
    { quantity: number; totalCents: number; hours: number[] }
  >();
  for (const sale of sales) {
    if (!sale.valid) {
      report.cancelled.count += 1;
      report.cancelled.totalCents += sale.totalCents;
      continue;
    }
    report.byMethod[sale.method].count += 1;
    report.byMethod[sale.method].totalCents += sale.totalCents;
    const day = days.get(sale.date.value) ?? { count: 0, totalCents: 0 };
    day.count += 1;
    day.totalCents += sale.totalCents;
    days.set(sale.date.value, day);
    const hour = Number(hourIn.format(sale.soldAt));
    for (const item of sale.items) {
      const product = products.get(item.productId) ?? {
        quantity: 0,
        totalCents: 0,
        hours: Array.from({ length: 24 }, () => 0),
      };
      product.quantity += item.quantity;
      product.totalCents += item.quantity * item.unitPriceCents;
      product.hours[hour] = (product.hours[hour] ?? 0) + item.quantity;
      products.set(item.productId, product);
    }
  }
  report.byDay = [...days.entries()]
    .map(([date, d]) => ({ date, ...d }))
    .sort((a, b) => a.date.localeCompare(b.date));
  report.byProduct = [...products.entries()]
    .map(([productId, p]) => ({
      productId,
      quantity: p.quantity,
      totalCents: p.totalCents,
      peakHour: p.hours.indexOf(Math.max(...p.hours)),
    }))
    .sort((a, b) => b.totalCents - a.totalCents);
  return report;
}

/** Período de relatório e de histórico: até 3 meses, para a consulta não varrer anos de vendas. */
export const MAX_PERIOD_DAYS = 92;

export function assertPeriod(from: CalendarDate, to: CalendarDate): void {
  const days = (to.toDate().getTime() - from.toDate().getTime()) / 86_400_000;
  if (days < 0) {
    throw new ValidationError('to', 'O fim do período vem antes do início.');
  }
  if (days > MAX_PERIOD_DAYS) {
    throw new ValidationError('to', 'Escolha um período de até 3 meses.');
  }
}
