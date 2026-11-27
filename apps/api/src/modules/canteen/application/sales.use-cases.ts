import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { Clock } from '../../../shared/application/clock.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import {
  CongregationId,
  parseIdentifier,
} from '../../../shared/domain/identifiers.js';
import {
  type CashEntry,
  type CashEntryKind,
  entryTotals,
  expectedCash,
} from '../domain/cash.js';
import type {
  CashEntryRepository,
  CashSessionRepository,
  CreditLimitRepository,
  CreditPaymentRepository,
  ProductRepository,
  SaleRepository,
} from '../domain/canteen.repositories.js';
import {
  CanteenAccessDeniedError,
  CashSessionNotFoundError,
  CreditAlreadyPaidError,
  CreditPaymentNotFoundError,
  MemberUnavailableError,
  PaymentExceedsDebtError,
  ProductUnavailableError,
  SaleNotFoundError,
} from '../domain/errors.js';
import {
  CashSessionId,
  CreditPaymentId,
  type OrderId,
  ProductId,
  SaleId,
} from '../domain/ids.js';
import {
  CashSession,
  CreditPayment,
  type PaymentMethod,
  type ReceiptMethod,
  Sale,
  type SaleItem,
  assertCreditAllowed,
  creditStatus,
} from '../domain/sales.js';
import { audited, manageable } from './catalog.use-cases.js';
import type {
  CanteenAccess,
  CongregationDirectory,
  MemberDirectory,
} from './ports.js';

/** Até quantos membros a busca do fiado devolve. */
const MAX_SEARCH = 20;
/** Nome mostrado para quem deve, mas foi anonimizado depois (a dívida continua; o nome, não). */
const ANONYMIZED = 'Membro anonimizado';

const memberRef = (raw: string) => parseIdentifier<'MemberRef'>(raw);

/** Lê a Cantina da congregação; fora do escopo é "sem permissão". */
function readable(access: CanteenAccess, raw: string): CongregationId {
  const congregationId = CongregationId.of(raw);
  if (!access.canRead(congregationId)) throw new CanteenAccessDeniedError();
  return congregationId;
}

/** O caixa em que a pessoa vende; se nem vê a congregação, o caixa "não existe". */
export async function sellingSession(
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
  if (!access.canSell(session.congregationId)) {
    throw new CanteenAccessDeniedError();
  }
  session.assertOpen();
  return session;
}

/** Cancelar mexe nas contas do caixa da venda (ou do recebimento): só enquanto ele está aberto (ADR 0027, item 10). */
async function assertSessionOpen(
  sessions: CashSessionRepository,
  context: RequestContext,
  sessionId: CashSessionId,
): Promise<void> {
  const session = await sessions.findById(context.organizationId, sessionId);
  if (!session) throw new CashSessionNotFoundError();
  session.assertOpen();
}

/** Venda ou recebimento que a pessoa pode cancelar; senão, "não existe" (se nem vê) ou "sem permissão". */
function cancellable<T extends { congregationId: CongregationId }>(
  item: T | null,
  access: CanteenAccess,
  notFound: () => Error,
): T {
  if (!item || !access.canRead(item.congregationId)) throw notFound();
  if (!access.canSell(item.congregationId)) {
    throw new CanteenAccessDeniedError();
  }
  return item;
}

/** Nomes dos membros por id; a leitura vai para a trilha ANTES de devolver (ADR 0013), só com a contagem. */
async function memberNames(
  members: MemberDirectory,
  audit: AuditLog,
  context: RequestContext,
  ids: readonly string[],
  action: string,
): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const found = await members.findMany(context.organizationId, unique);
  await audit.record({
    organizationId: context.organizationId,
    actorId: context.actorId,
    action,
    entity: 'member',
    entityId: null,
    metadata: { returned: found.length },
  });
  return new Map(found.map((m) => [m.id, m.fullName]));
}

/** A situação de um membro na Cantina de uma congregação. */
async function statusOf(
  sales: SaleRepository,
  payments: CreditPaymentRepository,
  context: RequestContext,
  congregationId: CongregationId,
  memberId: string,
) {
  const [credits, received] = await Promise.all([
    sales.listCredit(context.organizationId, congregationId, memberId),
    payments.list(context.organizationId, congregationId, memberId),
  ]);
  return creditStatus(credits, received);
}

// --- O caixa do dia (CAN-05) -------------------------------------------------------------------------------------------

export interface SaleView {
  id: string;
  soldAt: string;
  method: PaymentMethod;
  totalCents: number;
  memberId: string | null;
  memberName: string | null;
  items: { productId: string; quantity: number; unitPriceCents: number }[];
  cancelled: { reason: string; at: string } | null;
}

export interface PaymentView {
  id: string;
  receivedAt: string;
  memberId: string;
  memberName: string | null;
  amountCents: number;
  method: ReceiptMethod;
  cancelled: { reason: string; at: string } | null;
}

export interface CashEntryView {
  id: string;
  kind: CashEntryKind;
  method: ReceiptMethod;
  amountCents: number;
  description: string;
  createdAt: string;
  /** É um estorno (aponta para o movimento estornado). */
  reversesId: string | null;
  /** Já foi estornado por outro movimento. */
  reversed: boolean;
}

export interface ClosingView {
  at: string;
  expectedCents: number;
  countedCents: number;
  /** Contado − esperado: negativo é falta; positivo, sobra. */
  differenceCents: number;
  note: string | null;
}

export interface RegisterView {
  session: {
    id: string;
    date: string;
    openingCents: number;
    closing: ClosingView | null;
  } | null;
  sales: SaleView[];
  payments: PaymentView[];
  entries: CashEntryView[];
  totals: {
    /** Vendas válidas por forma de pagamento (o fiado à parte: não entra dinheiro). */
    salesCents: Record<PaymentMethod, number>;
    /** Recebimentos de fiado válidos por forma. */
    receivedCents: Record<ReceiptMethod, number>;
    /** Reforços, sangrias e despesas (com os estornos descontados). */
    entriesCents: Record<CashEntryKind, number>;
    /** O que deve haver na gaveta agora (`expectedCash`). */
    cashInDrawerCents: number;
  };
}

export const closingView = (session: CashSession): ClosingView | null => {
  const c = session.closing;
  return c === null
    ? null
    : {
        at: c.at.toISOString(),
        expectedCents: c.expectedCents,
        countedCents: c.countedCents,
        differenceCents: c.countedCents - c.expectedCents,
        note: c.note,
      };
};

export function entryViews(entries: readonly CashEntry[]): CashEntryView[] {
  const reversed = new Set(entries.flatMap((e) => e.reversesId ?? []));
  return entries.map((e) => ({
    id: e.id,
    kind: e.kind,
    method: e.method,
    amountCents: e.amountCents,
    description: e.description,
    createdAt: e.createdAt.toISOString(),
    reversesId: e.reversesId,
    reversed: reversed.has(e.id),
  }));
}

/** Os totais de um caixa, sem nomes de membros: servem ao caixa do dia e à consulta do Tesoureiro. */
export function registerTotals(input: {
  session: CashSession;
  sales: readonly Sale[];
  payments: readonly CreditPayment[];
  entries: readonly CashEntry[];
}): RegisterView['totals'] {
  const totals: RegisterView['totals'] = {
    salesCents: { CASH: 0, PIX: 0, CARD: 0, CREDIT: 0 },
    receivedCents: { CASH: 0, PIX: 0, CARD: 0 },
    entriesCents: entryTotals(input.entries),
    cashInDrawerCents: expectedCash(input),
  };
  for (const s of input.sales.filter((s) => s.valid)) {
    totals.salesCents[s.method] += s.totalCents;
  }
  for (const p of input.payments.filter((p) => p.valid)) {
    totals.receivedCents[p.method] += p.amountCents;
  }
  return totals;
}

const cancelledView = (c: Sale['cancellation']) =>
  c === null ? null : { reason: c.reason, at: c.at.toISOString() };

/** O caixa do dia (a data é a do celular, ADR 0027, item 9): vendas, recebimentos e totais. */
export class GetRegisterUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly sales: SaleRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly entries: CashEntryRepository,
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string; date: string },
  ): Promise<RegisterView> {
    const congregationId = readable(access, query.congregationId);
    const session = await this.sessions.findByDate(
      context.organizationId,
      congregationId,
      CalendarDate.parse(query.date, 'date'),
    );
    if (!session) {
      return {
        session: null,
        sales: [],
        payments: [],
        entries: [],
        totals: {
          salesCents: { CASH: 0, PIX: 0, CARD: 0, CREDIT: 0 },
          receivedCents: { CASH: 0, PIX: 0, CARD: 0 },
          entriesCents: { SUPPLY: 0, WITHDRAWAL: 0, EXPENSE: 0 },
          cashInDrawerCents: 0,
        },
      };
    }

    const [sales, payments, entries] = await Promise.all([
      this.sales.listBySession(context.organizationId, session.id),
      this.payments.listBySession(context.organizationId, session.id),
      this.entries.listBySession(context.organizationId, session.id),
    ]);
    const totals = registerTotals({ session, sales, payments, entries });

    const names = await memberNames(
      this.members,
      this.audit,
      context,
      [
        ...sales.flatMap((s) => (s.memberId ? [s.memberId] : [])),
        ...payments.map((p) => p.memberId),
      ],
      'canteen.register_members_read',
    );
    return {
      session: {
        id: session.id,
        date: session.date.value,
        openingCents: session.openingCents,
        closing: closingView(session),
      },
      entries: entryViews(entries),
      sales: sales.map((s) => ({
        id: s.id,
        soldAt: s.soldAt.toISOString(),
        method: s.method,
        totalCents: s.totalCents,
        memberId: s.memberId,
        memberName: s.memberId ? (names.get(s.memberId) ?? ANONYMIZED) : null,
        items: s.items.map((i) => ({ ...i })),
        cancelled: cancelledView(s.cancellation),
      })),
      payments: payments.map((p) => ({
        id: p.id,
        receivedAt: p.receivedAt.toISOString(),
        memberId: p.memberId,
        memberName: names.get(p.memberId) ?? ANONYMIZED,
        amountCents: p.amountCents,
        method: p.method,
        cancelled: cancelledView(p.cancellation),
      })),
      totals,
    };
  }
}

/** Abre o caixa do dia com o troco da gaveta. A data vem do celular; o servidor confere com o relógio dele. */
export class OpenRegisterUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly directory: CongregationDirectory,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: { congregationId: string; date: string; openingCents: number },
  ): Promise<{ id: string }> {
    const congregationId = await manageable(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const session = CashSession.open({
      id: CashSessionId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      date: CalendarDate.parse(command.date, 'date'),
      openingCents: command.openingCents,
      openedBy: context.actorId,
      todayUtc: CalendarDate.fromInstant(this.clock.now()),
    });
    await this.sessions.add(session);
    await audited(
      this.audit,
      context,
      'canteen.register_opened',
      'canteen_cash_session',
      session.id,
      { date: session.date.value, openingCents: session.openingCents },
    );
    return { id: session.id };
  }
}

// --- Venda (CAN-06 a CAN-08) -------------------------------------------------------------------------------------------

/**
 * Vende no caixa: o preço vem do cardápio (nunca do celular). Fiado só para membro desta igreja, e a regra do mês e o
 * limite podem recusar (ADR 0027, item 4).
 * shortcut: duas vendas fiadas simultâneas ao mesmo membro podem passar juntas do limite; travar por membro se acontecer.
 */
export class SellUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly sales: SaleRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly products: ProductRepository,
    private readonly limits: CreditLimitRepository,
    private readonly members: MemberDirectory,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: {
      sessionId: string;
      items: readonly { productId: string; quantity: number }[];
      method: PaymentMethod;
      memberId: string | null;
    },
  ): Promise<{ id: string; totalCents: number }> {
    const session = await sellingSession(
      this.sessions,
      context,
      access,
      command.sessionId,
    );
    const items = await Promise.all(
      command.items.map(async (item) => {
        const product = await this.products.findById(
          context.organizationId,
          ProductId.of(item.productId),
        );
        if (
          !product ||
          !product.active ||
          product.congregationId !== session.congregationId
        ) {
          throw new ProductUnavailableError();
        }
        return {
          productId: product.id,
          quantity: item.quantity,
          unitPriceCents: product.priceCents,
        };
      }),
    );
    return recordSale(
      {
        sales: this.sales,
        payments: this.payments,
        limits: this.limits,
        members: this.members,
        ids: this.ids,
        clock: this.clock,
        audit: this.audit,
      },
      context,
      { session, items, method: command.method, memberId: command.memberId },
    );
  }
}

export interface RecordSaleDeps {
  sales: SaleRepository;
  payments: CreditPaymentRepository;
  limits: CreditLimitRepository;
  members: MemberDirectory;
  ids: IdGenerator;
  clock: Clock;
  audit: AuditLog;
}

/**
 * O miolo da venda (CAN-06/07): cria a venda imutável, aplica a regra do fiado (30 dias e limite), grava e registra na
 * trilha. Usado pela venda rápida (preços do cardápio agora) e pelo Receber do pedido (preços guardados no pedido, ADR 0033).
 */
export async function recordSale(
  deps: RecordSaleDeps,
  context: RequestContext,
  command: {
    session: CashSession;
    items: readonly SaleItem[];
    method: PaymentMethod;
    memberId: string | null;
    orderId?: OrderId | null;
  },
): Promise<{ id: string; totalCents: number }> {
  const { session } = command;
  const memberId =
    command.memberId === null ? null : memberRef(command.memberId);
  const sale = Sale.create({
    id: SaleId.of(deps.ids.next()),
    session,
    items: command.items,
    method: command.method,
    memberId,
    soldBy: context.actorId,
    soldAt: deps.clock.now(),
    orderId: command.orderId ?? null,
  });

  if (sale.method === 'CREDIT' && memberId !== null) {
    const [found] = await deps.members.findMany(context.organizationId, [
      memberId,
    ]);
    if (!found) throw new MemberUnavailableError();
    const [status, limitCents] = await Promise.all([
      statusOf(
        deps.sales,
        deps.payments,
        context,
        session.congregationId,
        memberId,
      ),
      deps.limits.find(context.organizationId, session.congregationId),
    ]);
    assertCreditAllowed({
      status,
      limitCents,
      totalCents: sale.totalCents,
      date: sale.date,
    });
  }

  await deps.sales.add(sale);
  await audited(
    deps.audit,
    context,
    'canteen.sale_recorded',
    'canteen_sale',
    sale.id,
    { totalCents: sale.totalCents, method: sale.method },
  );
  return { id: sale.id, totalCents: sale.totalCents };
}

/** Cancela a venda com motivo. Fiado já pago não se cancela: a dívida ficaria negativa (cancele o recebimento antes). */
export class CancelSaleUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly sales: SaleRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: { id: string; reason: string },
  ): Promise<void> {
    const sale = cancellable(
      await this.sales.findById(context.organizationId, SaleId.of(command.id)),
      access,
      () => new SaleNotFoundError(),
    );
    await assertSessionOpen(this.sessions, context, sale.sessionId);
    if (sale.valid && sale.method === 'CREDIT' && sale.memberId !== null) {
      const status = await statusOf(
        this.sales,
        this.payments,
        context,
        sale.congregationId,
        sale.memberId,
      );
      if (status.debtCents < sale.totalCents) {
        throw new CreditAlreadyPaidError();
      }
    }
    sale.cancel({
      at: this.clock.now(),
      by: context.actorId,
      reason: command.reason,
    });
    await this.sales.saveCancellation(sale);
    await audited(
      this.audit,
      context,
      'canteen.sale_cancelled',
      'canteen_sale',
      sale.id,
      { totalCents: sale.totalCents, method: sale.method },
    );
  }
}

// --- Fiado (CAN-09 e CAN-10) -------------------------------------------------------------------------------------------

/** A busca de membros do fiado: só da congregação, mínima e auditada (ADR 0015). */
export class SearchCanteenMembersUseCase {
  constructor(
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string; search: string },
  ): Promise<{ id: string; fullName: string }[]> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canSell(congregationId)) throw new CanteenAccessDeniedError();
    const search = query.search.trim();
    if (search.length < 2 || search.length > 100) {
      throw new ValidationError(
        'search',
        'A busca deve ter entre 2 e 100 caracteres.',
      );
    }
    const found = await this.members.search(context.organizationId, {
      congregationIds: [congregationId],
      term: search,
      limit: MAX_SEARCH,
    });
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'canteen.members_searched',
      entity: 'member',
      entityId: null,
      metadata: { returned: found.length },
    });
    return found.map((m) => ({ id: m.id, fullName: m.fullName }));
  }
}

export interface DebtorView {
  memberId: string;
  fullName: string;
  debtCents: number;
  /** Desde quando há fiado em aberto (o mais antigo); a tela conta os dias. */
  oldestOpenDate: string;
}

/** Quem deve e quanto, com o limite da congregação. Quem deve quanto é dado sensível: leitura auditada. */
export class ListDebtorsUseCase {
  constructor(
    private readonly sales: SaleRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly limits: CreditLimitRepository,
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string },
  ): Promise<{ limitCents: number | null; debtors: DebtorView[] }> {
    const congregationId = readable(access, query.congregationId);
    const [credits, received, limitCents] = await Promise.all([
      this.sales.listCredit(context.organizationId, congregationId, null),
      this.payments.list(context.organizationId, congregationId, null),
      this.limits.find(context.organizationId, congregationId),
    ]);
    const memberIds = [
      ...new Set(credits.flatMap((s) => (s.memberId ? [s.memberId] : []))),
    ];
    const owing = memberIds
      .map((memberId) => ({
        memberId,
        ...creditStatus(
          credits.filter((s) => s.memberId === memberId),
          received.filter((p) => p.memberId === memberId),
        ),
      }))
      .filter((d) => d.debtCents > 0 && d.oldestOpenDate !== null);
    const names = await memberNames(
      this.members,
      this.audit,
      context,
      owing.map((d) => d.memberId),
      'canteen.debtors_read',
    );
    return {
      limitCents,
      debtors: owing
        .map((d) => ({
          memberId: d.memberId,
          fullName: names.get(d.memberId) ?? ANONYMIZED,
          debtCents: d.debtCents,
          oldestOpenDate: d.oldestOpenDate!.value,
        }))
        // Quem deve há mais tempo primeiro: é quem a regra do mês vai barrar.
        .sort(
          (a, b) =>
            a.oldestOpenDate.localeCompare(b.oldestOpenDate) ||
            a.fullName.localeCompare(b.fullName, 'pt-BR'),
        ),
    };
  }
}

export interface MemberCreditView {
  memberId: string;
  fullName: string;
  debtCents: number;
  oldestOpenDate: string | null;
  limitCents: number | null;
  /** Fiados e recebimentos (válidos e cancelados), do mais antigo para o mais novo. */
  entries: {
    kind: 'SALE' | 'PAYMENT';
    id: string;
    date: string;
    at: string;
    amountCents: number;
    method: PaymentMethod;
    cancelled: { reason: string; at: string } | null;
  }[];
}

/** O extrato do fiado de um membro: usado ao escolher o membro no caixa e na tela do fiado. Leitura auditada. */
export class GetMemberCreditUseCase {
  constructor(
    private readonly sales: SaleRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly limits: CreditLimitRepository,
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string; memberId: string },
  ): Promise<MemberCreditView> {
    const congregationId = readable(access, query.congregationId);
    const memberId = memberRef(query.memberId);
    const [credits, received, limitCents] = await Promise.all([
      this.sales.listCredit(context.organizationId, congregationId, memberId),
      this.payments.list(context.organizationId, congregationId, memberId),
      this.limits.find(context.organizationId, congregationId),
    ]);
    const names = await memberNames(
      this.members,
      this.audit,
      context,
      [memberId],
      'canteen.member_credit_read',
    );
    if (!names.has(memberId) && credits.length === 0) {
      throw new MemberUnavailableError();
    }
    const status = creditStatus(credits, received);
    const entries: MemberCreditView['entries'] = [
      ...credits.map((s) => ({
        kind: 'SALE' as const,
        id: s.id,
        date: s.date.value,
        at: s.soldAt.toISOString(),
        amountCents: s.totalCents,
        method: s.method,
        cancelled: cancelledView(s.cancellation),
      })),
      ...received.map((p) => ({
        kind: 'PAYMENT' as const,
        id: p.id,
        date: p.date.value,
        at: p.receivedAt.toISOString(),
        amountCents: p.amountCents,
        method: p.method,
        cancelled: cancelledView(p.cancellation),
      })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    return {
      memberId,
      fullName: names.get(memberId) ?? ANONYMIZED,
      debtCents: status.debtCents,
      oldestOpenDate: status.oldestOpenDate?.value ?? null,
      limitCents,
      entries,
    };
  }
}

/** Recebe fiado num caixa aberto: até o valor da dívida, em dinheiro, PIX ou cartão. */
export class ReceivePaymentUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly sales: SaleRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: {
      sessionId: string;
      memberId: string;
      amountCents: number;
      method: ReceiptMethod;
    },
  ): Promise<{ id: string }> {
    const session = await sellingSession(
      this.sessions,
      context,
      access,
      command.sessionId,
    );
    const memberId = memberRef(command.memberId);
    const payment = CreditPayment.receive({
      id: CreditPaymentId.of(this.ids.next()),
      session,
      memberId,
      amountCents: command.amountCents,
      method: command.method,
      receivedBy: context.actorId,
      receivedAt: this.clock.now(),
    });
    const status = await statusOf(
      this.sales,
      this.payments,
      context,
      session.congregationId,
      memberId,
    );
    if (payment.amountCents > status.debtCents) {
      throw new PaymentExceedsDebtError();
    }
    await this.payments.add(payment);
    await audited(
      this.audit,
      context,
      'canteen.payment_received',
      'canteen_credit_payment',
      payment.id,
      { amountCents: payment.amountCents, method: payment.method },
    );
    return { id: payment.id };
  }
}

/** Cancela um recebimento lançado errado; a dívida volta. */
export class CancelPaymentUseCase {
  constructor(
    private readonly sessions: CashSessionRepository,
    private readonly payments: CreditPaymentRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: { id: string; reason: string },
  ): Promise<void> {
    const payment = cancellable(
      await this.payments.findById(
        context.organizationId,
        CreditPaymentId.of(command.id),
      ),
      access,
      () => new CreditPaymentNotFoundError(),
    );
    await assertSessionOpen(this.sessions, context, payment.sessionId);
    payment.cancel({
      at: this.clock.now(),
      by: context.actorId,
      reason: command.reason,
    });
    await this.payments.saveCancellation(payment);
    await audited(
      this.audit,
      context,
      'canteen.payment_cancelled',
      'canteen_credit_payment',
      payment.id,
      { amountCents: payment.amountCents },
    );
  }
}

/** Define (ou tira, com `null`) o limite do fiado da congregação. Zero desliga o fiado. */
export class SetCreditLimitUseCase {
  constructor(
    private readonly limits: CreditLimitRepository,
    private readonly directory: CongregationDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: { congregationId: string; limitCents: number | null },
  ): Promise<void> {
    const congregationId = await manageable(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const limit = command.limitCents;
    if (
      limit !== null &&
      (!Number.isInteger(limit) || limit < 0 || limit > 10_000_000)
    ) {
      throw new ValidationError('limitCents', 'Limite inválido.');
    }
    await this.limits.set(context.organizationId, congregationId, limit);
    await audited(
      this.audit,
      context,
      'canteen.credit_limit_set',
      'congregation',
      congregationId,
      { limitCents: limit },
    );
  }
}
