import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { Clock } from '../../../shared/application/clock.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import {
  CashEntry,
  type CashEntryKind,
  type SalesReport,
  assertPeriod,
  expectedCash,
  salesReport,
} from '../domain/cash.js';
import type {
  CashEntryRepository,
  CashSessionRepository,
  CreditPaymentRepository,
  ProductRepository,
  SaleRepository,
} from '../domain/canteen.repositories.js';
import {
  CanteenAccessDeniedError,
  CashEntryNotFoundError,
  CashSessionNotFoundError,
} from '../domain/errors.js';
import { CashEntryId, CashSessionId } from '../domain/ids.js';
import type { CashSession, ReceiptMethod } from '../domain/sales.js';
import { audited } from './catalog.use-cases.js';
import type { CanteenAccess } from './ports.js';
import {
  type ClosingView,
  type RegisterView,
  closingView,
  registerTotals,
} from './sales.use-cases.js';

/**
 * Quem pode lançar cada movimento (ADR 0027, item 10): reforço e sangria acontecem no meio do evento, então quem vende
 * faz; despesa é de quem cuida da Cantina.
 */
const mayRecord = (
  access: CanteenAccess,
  kind: CashEntryKind,
  congregationId: CongregationId,
) =>
  kind === 'EXPENSE'
    ? access.canManage(congregationId)
    : access.canSell(congregationId);

/** O caixa pelo id; se a pessoa nem vê a congregação, ele "não existe". */
async function visibleSession(
  sessions: CashSessionRepository,
  context: RequestContext,
  access: CanteenAccess,
  raw: string,
): Promise<CashSession> {
  const session = await sessions.findById(
    context.organizationId,
    CashSessionId.of(raw),
  );
  if (!session || !access.canRead(session.congregationId)) {
    throw new CashSessionNotFoundError();
  }
  return session;
}

/** Lança reforço, sangria ou despesa num caixa aberto. */
export class RecordCashEntryUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly entries: CashEntryRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: {
      sessionId: string;
      kind: CashEntryKind;
      method: ReceiptMethod;
      amountCents: number;
      description: string;
    },
  ): Promise<{ id: string }> {
    const session = await visibleSession(
      this.sessions,
      context,
      access,
      command.sessionId,
    );
    if (!mayRecord(access, command.kind, session.congregationId)) {
      throw new CanteenAccessDeniedError();
    }
    const entry = CashEntry.record({
      id: CashEntryId.of(this.ids.next()),
      session,
      kind: command.kind,
      method: command.method,
      amountCents: command.amountCents,
      description: command.description,
      by: context.actorId,
      at: this.clock.now(),
    });
    await this.entries.add(entry);
    await audited(
      this.audit,
      context,
      'canteen.cash_entry_recorded',
      'canteen_cash_entry',
      entry.id,
      {
        kind: entry.kind,
        method: entry.method,
        amountCents: entry.amountCents,
      },
    );
    return { id: entry.id };
  }
}

/** Estorna um movimento lançado errado, no mesmo caixa (que precisa estar aberto). */
export class ReverseCashEntryUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly entries: CashEntryRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: { id: string; reason: string },
  ): Promise<{ id: string }> {
    const entry = await this.entries.findById(
      context.organizationId,
      CashEntryId.of(command.id),
    );
    if (!entry || !access.canRead(entry.congregationId)) {
      throw new CashEntryNotFoundError();
    }
    if (!mayRecord(access, entry.kind, entry.congregationId)) {
      throw new CanteenAccessDeniedError();
    }
    const session = await this.sessions.findById(
      context.organizationId,
      entry.sessionId,
    );
    if (!session) throw new CashSessionNotFoundError();
    const reversal = entry.reverse({
      id: CashEntryId.of(this.ids.next()),
      session,
      reason: command.reason,
      by: context.actorId,
      at: this.clock.now(),
      alreadyReversed: await this.entries.isReversed(
        context.organizationId,
        entry.id,
      ),
    });
    await this.entries.add(reversal);
    await audited(
      this.audit,
      context,
      'canteen.cash_entry_reversed',
      'canteen_cash_entry',
      reversal.id,
      { reverses: entry.id, amountCents: entry.amountCents },
    );
    return { id: reversal.id };
  }
}

/**
 * Fecha o caixa com o dinheiro contado. O esperado é calculado aqui, com tudo o que entrou e saiu até agora, e fica
 * gravado (ADR 0027, item 10). Depois disso, nada mais muda neste caixa.
 * shortcut: uma venda que chegue entre o cálculo e a gravação fica fora do esperado; travar o caixa se acontecer.
 */
export class CloseRegisterUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly sales: SaleRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly entries: CashEntryRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: { sessionId: string; countedCents: number; note: string },
  ): Promise<ClosingView> {
    const session = await visibleSession(
      this.sessions,
      context,
      access,
      command.sessionId,
    );
    if (!access.canManage(session.congregationId)) {
      throw new CanteenAccessDeniedError();
    }
    const [sales, payments, entries] = await Promise.all([
      this.sales.listBySession(context.organizationId, session.id),
      this.payments.listBySession(context.organizationId, session.id),
      this.entries.listBySession(context.organizationId, session.id),
    ]);
    session.close({
      at: this.clock.now(),
      by: context.actorId,
      countedCents: command.countedCents,
      expectedCents: expectedCash({ session, sales, payments, entries }),
      note: command.note,
    });
    await this.sessions.saveClosing(session);
    const view = closingView(session)!;
    await audited(
      this.audit,
      context,
      'canteen.register_closed',
      'canteen_cash_session',
      session.id,
      {
        expectedCents: view.expectedCents,
        countedCents: view.countedCents,
      },
    );
    return view;
  }
}

/** Um caixa no histórico: totais por forma, movimentos e fechamento. Sem nomes de membros (ADR 0027, item 10). */
export interface RegisterSummary {
  id: string;
  date: string;
  openingCents: number;
  totals: RegisterView['totals'];
  closing: ClosingView | null;
}

/** O histórico dos caixas de um período (até 3 meses): a consulta do Tesoureiro (`canteen:cash-read`). */
export class ListRegistersUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly sales: SaleRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly entries: CashEntryRepository,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string; from: string; to: string },
  ): Promise<RegisterSummary[]> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canReadCash(congregationId)) {
      throw new CanteenAccessDeniedError();
    }
    const from = CalendarDate.parse(query.from, 'from');
    const to = CalendarDate.parse(query.to, 'to');
    assertPeriod(from, to);
    const sessions = await this.sessions.listByPeriod(
      context.organizationId,
      congregationId,
      from,
      to,
    );
    // shortcut: três consultas por caixa (até ~92 caixas no período); juntar numa só se ficar lento.
    return Promise.all(
      sessions.map(async (session) => {
        const [sales, payments, entries] = await Promise.all([
          this.sales.listBySession(context.organizationId, session.id),
          this.payments.listBySession(context.organizationId, session.id),
          this.entries.listBySession(context.organizationId, session.id),
        ]);
        return {
          id: session.id,
          date: session.date.value,
          openingCents: session.openingCents,
          totals: registerTotals({ session, sales, payments, entries }),
          closing: closingView(session),
        };
      }),
    );
  }
}

export interface SalesReportView extends Omit<SalesReport, 'byProduct'> {
  byProduct: (SalesReport['byProduct'][number] & { name: string })[];
}

/** O relatório de vendas do período (CAN-R): por forma, por dia e por produto, com o horário de mais venda. */
export class GetSalesReportUseCase {
  constructor(
    private readonly sales: SaleRepository,
    private readonly products: ProductRepository,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string; from: string; to: string },
  ): Promise<SalesReportView> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canRead(congregationId)) throw new CanteenAccessDeniedError();
    const from = CalendarDate.parse(query.from, 'from');
    const to = CalendarDate.parse(query.to, 'to');
    assertPeriod(from, to);
    const [sales, products] = await Promise.all([
      this.sales.listByPeriod(context.organizationId, congregationId, from, to),
      this.products.list(context.organizationId, [congregationId]),
    ]);
    const names = new Map(products.map((p) => [p.id, p.name] as const));
    const report = salesReport(sales);
    return {
      ...report,
      byProduct: report.byProduct.map((p) => ({
        ...p,
        name: names.get(p.productId) ?? 'Produto removido',
      })),
    };
  }
}
