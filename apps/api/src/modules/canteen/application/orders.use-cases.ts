import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { Clock } from '../../../shared/application/clock.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import {
  CongregationId,
  type OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type {
  CashSessionRepository,
  CreditLimitRepository,
  CreditPaymentRepository,
  CustomerRepository,
  OrderRepository,
  OrderWithSale,
  ProductRepository,
  SaleRepository,
} from '../domain/canteen.repositories.js';
import { Customer } from '../domain/customers.js';
import {
  CanteenAccessDeniedError,
  CustomerNotFoundError,
  MemberUnavailableError,
  OrderNotFoundError,
  ProductUnavailableError,
} from '../domain/errors.js';
import { CustomerId, OrderId, ProductId } from '../domain/ids.js';
import { assertReceivable, type Buyer, Order } from '../domain/orders.js';
import type { PaymentMethod, SaleItem } from '../domain/sales.js';
import { audited } from './catalog.use-cases.js';
import type { CanteenAccess, MemberDirectory } from './ports.js';
import { recordSale, sellingSession } from './sales.use-cases.js';

export interface OrderDeps {
  orders: OrderRepository;
  sessions: CashSessionRepository;
  sales: SaleRepository;
  payments: CreditPaymentRepository;
  limits: CreditLimitRepository;
  products: ProductRepository;
  customers: CustomerRepository;
  members: MemberDirectory;
  ids: IdGenerator;
  clock: Clock;
  audit: AuditLog;
}

/** Quem compra, como a tela manda: membro, cliente da Cantina ou um nome digitado (que pode virar cliente na hora). */
export type BuyerInput =
  | { kind: 'member'; id: string }
  | { kind: 'customer'; id: string }
  | { kind: 'name'; name: string; save?: boolean; phone?: string | null };

export interface OrderItemInput {
  productId: string;
  quantity: number;
}

export interface OrderView {
  id: string;
  congregationId: string;
  number: number;
  buyer: {
    kind: 'member' | 'customer' | 'name';
    id: string | null;
    name: string;
    phone: string | null;
  };
  items: {
    productId: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
    /** O produto ainda está à venda (fora do cardápio, o pedido se recebe com o preço guardado). */
    available: boolean;
  }[];
  totalCents: number;
  createdAt: string;
  status: 'OPEN' | 'RECEIVED' | 'CANCELLED';
  saleId: string | null;
}

/** O pedido que a pessoa pode mexer (vende na congregação dele); senão, "não existe" ou "sem permissão". */
async function changeable(
  deps: OrderDeps,
  context: RequestContext,
  access: CanteenAccess,
  id: string,
): Promise<OrderWithSale> {
  const found = await deps.orders.findById(
    context.organizationId,
    OrderId.of(id),
  );
  if (!found || !access.canRead(found.order.congregationId)) {
    throw new OrderNotFoundError();
  }
  if (!access.canSell(found.order.congregationId)) {
    throw new CanteenAccessDeniedError();
  }
  return found;
}

/** Itens com o preço do cardápio de agora; os que já estavam no pedido mantêm o preço guardado. */
async function priced(
  deps: OrderDeps,
  context: RequestContext,
  congregationId: CongregationId,
  items: readonly OrderItemInput[],
  kept: readonly SaleItem[] = [],
): Promise<SaleItem[]> {
  return Promise.all(
    items.map(async (item) => {
      const productId = ProductId.of(item.productId);
      const previous = kept.find((k) => k.productId === productId);
      if (previous) {
        return {
          productId,
          quantity: item.quantity,
          unitPriceCents: previous.unitPriceCents,
        };
      }
      const product = await deps.products.findById(
        context.organizationId,
        productId,
      );
      if (
        !product ||
        !product.active ||
        product.congregationId !== congregationId
      ) {
        throw new ProductUnavailableError();
      }
      return {
        productId,
        quantity: item.quantity,
        unitPriceCents: product.priceCents,
      };
    }),
  );
}

async function resolveBuyer(
  deps: OrderDeps,
  context: RequestContext,
  congregationId: CongregationId,
  input: BuyerInput,
): Promise<Buyer> {
  if (input.kind === 'member') {
    const [found] = await deps.members.findMany(context.organizationId, [
      input.id,
    ]);
    if (!found) throw new MemberUnavailableError();
    return { kind: 'member', memberId: found.id };
  }
  if (input.kind === 'customer') {
    const customer = await deps.customers.findById(
      context.organizationId,
      CustomerId.of(input.id),
    );
    if (!customer || customer.congregationId !== congregationId) {
      throw new CustomerNotFoundError();
    }
    return { kind: 'customer', customerId: customer.id };
  }
  if (!input.save) return { kind: 'name', name: input.name };
  // "Salvar como cliente da Cantina": nasce aqui e o pedido já aponta para ele.
  const customer = Customer.create({
    id: CustomerId.of(deps.ids.next()),
    organizationId: context.organizationId,
    congregationId,
    name: input.name,
    phone: input.phone ?? null,
  });
  await deps.customers.add(customer);
  await audited(
    deps.audit,
    context,
    'canteen.customer_created',
    'canteen_customer',
    customer.id,
  );
  return { kind: 'customer', customerId: customer.id };
}

/** Monta as telas: nomes dos produtos, dos membros (consulta mínima, ADR 0001) e dos clientes. */
async function views(
  deps: OrderDeps,
  organizationId: OrganizationId,
  found: readonly OrderWithSale[],
): Promise<OrderView[]> {
  if (found.length === 0) return [];
  const congregations = [...new Set(found.map((f) => f.order.congregationId))];
  const memberIds = found.flatMap((f) =>
    f.order.buyer.kind === 'member' ? [f.order.buyer.memberId] : [],
  );
  const customerIds = [
    ...new Set(
      found.flatMap((f) =>
        f.order.buyer.kind === 'customer' ? [f.order.buyer.customerId] : [],
      ),
    ),
  ];
  const [products, members, customers] = await Promise.all([
    deps.products.list(organizationId, congregations),
    memberIds.length
      ? deps.members.findMany(organizationId, memberIds)
      : Promise.resolve([]),
    Promise.all(
      customerIds.map((id) => deps.customers.findById(organizationId, id)),
    ),
  ]);
  const product = new Map(products.map((p) => [p.id as string, p] as const));
  const member = new Map(members.map((m) => [m.id, m.fullName] as const));
  const customer = new Map(
    customers.flatMap((c) => (c ? [[c.id as string, c] as const] : [])),
  );
  return found.map(({ order, activeSaleId }) => {
    const b = order.buyer;
    const buyer =
      b.kind === 'member'
        ? {
            kind: b.kind,
            id: b.memberId,
            name: member.get(b.memberId) ?? 'Membro',
            phone: null,
          }
        : b.kind === 'customer'
          ? {
              kind: b.kind,
              id: b.customerId as string,
              name: customer.get(b.customerId)?.name ?? 'Cliente removido',
              phone: customer.get(b.customerId)?.phone ?? null,
            }
          : { kind: b.kind, id: null, name: b.name, phone: null };
    return {
      id: order.id,
      congregationId: order.congregationId,
      number: order.number,
      buyer,
      items: order.items.map((i) => {
        const p = product.get(i.productId);
        return {
          productId: i.productId,
          name: p?.name ?? 'Produto',
          quantity: i.quantity,
          unitPriceCents: i.unitPriceCents,
          available: p?.active ?? false,
        };
      }),
      totalCents: order.totalCents,
      createdAt: order.createdAt.toISOString(),
      status:
        order.status === 'CANCELLED'
          ? 'CANCELLED'
          : activeSaleId
            ? 'RECEIVED'
            : 'OPEN',
      saleId: activeSaleId,
    };
  });
}

async function viewOf(
  deps: OrderDeps,
  context: RequestContext,
  id: OrderId,
): Promise<OrderView> {
  const found = await deps.orders.findById(context.organizationId, id);
  if (!found) throw new OrderNotFoundError();
  const [view] = await views(deps, context.organizationId, [found]);
  return view!;
}

/** Faz o pedido (ADR 0033): exige o caixa do dia aberto; os itens entram com o preço do cardápio de agora. */
export class CreateOrderUseCase {
  constructor(private readonly deps: OrderDeps) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: {
      sessionId: string;
      buyer: BuyerInput;
      items: readonly OrderItemInput[];
    },
  ): Promise<OrderView> {
    const session = await sellingSession(
      this.deps.sessions,
      context,
      access,
      command.sessionId,
    );
    const items = await priced(
      this.deps,
      context,
      session.congregationId,
      command.items,
    );
    const buyer = await resolveBuyer(
      this.deps,
      context,
      session.congregationId,
      command.buyer,
    );
    const order = Order.create({
      id: OrderId.of(this.deps.ids.next()),
      organizationId: context.organizationId,
      congregationId: session.congregationId,
      number: 0,
      buyer,
      items,
      createdBy: context.actorId,
      createdAt: this.deps.clock.now(),
    });
    await this.deps.orders.add(order);
    await audited(
      this.deps.audit,
      context,
      'canteen.order_created',
      'canteen_order',
      order.id,
      { totalCents: order.totalCents },
    );
    return viewOf(this.deps, context, order.id);
  }
}

/** Muda itens e/ou comprador do pedido aberto. Não exige caixa aberto: ainda não é dinheiro. */
export class UpdateOrderUseCase {
  constructor(private readonly deps: OrderDeps) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    id: string,
    command: { buyer?: BuyerInput; items?: readonly OrderItemInput[] },
  ): Promise<OrderView> {
    const { order, activeSaleId } = await changeable(
      this.deps,
      context,
      access,
      id,
    );
    assertReceivable(order, activeSaleId);
    if (command.items) {
      order.changeItems(
        await priced(
          this.deps,
          context,
          order.congregationId,
          command.items,
          order.items,
        ),
      );
    }
    if (command.buyer) {
      order.changeBuyer(
        await resolveBuyer(
          this.deps,
          context,
          order.congregationId,
          command.buyer,
        ),
      );
    }
    await this.deps.orders.save(order);
    await audited(
      this.deps.audit,
      context,
      'canteen.order_updated',
      'canteen_order',
      order.id,
      { totalCents: order.totalCents },
    );
    return viewOf(this.deps, context, order.id);
  }
}

/** Cancela o pedido aberto, sem motivo (não é dinheiro); quem e quando ficam na trilha e no pedido. */
export class CancelOrderUseCase {
  constructor(private readonly deps: OrderDeps) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    id: string,
  ): Promise<void> {
    const { order, activeSaleId } = await changeable(
      this.deps,
      context,
      access,
      id,
    );
    assertReceivable(order, activeSaleId);
    order.cancel(context.actorId, this.deps.clock.now());
    await this.deps.orders.save(order);
    await audited(
      this.deps.audit,
      context,
      'canteen.order_cancelled',
      'canteen_order',
      order.id,
    );
  }
}

/**
 * Recebe o pedido: cria a venda (imutável) no caixa aberto de HOJE, com os preços guardados no pedido. Fiado só para membro
 * (regra da igreja). Dois toques ao mesmo tempo: o índice parcial deixa passar um só.
 */
export class ReceiveOrderUseCase {
  constructor(private readonly deps: OrderDeps) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    id: string,
    command: { sessionId: string; method: PaymentMethod },
  ): Promise<{ saleId: string; totalCents: number }> {
    const { order, activeSaleId } = await changeable(
      this.deps,
      context,
      access,
      id,
    );
    assertReceivable(order, activeSaleId);
    const session = await sellingSession(
      this.deps.sessions,
      context,
      access,
      command.sessionId,
    );
    if (session.congregationId !== order.congregationId) {
      throw new OrderNotFoundError();
    }
    const buyer = order.buyer;
    if (command.method === 'CREDIT' && buyer.kind !== 'member') {
      throw new ValidationError('method', 'Fiado só para membro.');
    }
    const sale = await recordSale(this.deps, context, {
      session,
      items: order.items,
      method: command.method,
      memberId:
        command.method === 'CREDIT' && buyer.kind === 'member'
          ? buyer.memberId
          : null,
      orderId: order.id,
    });
    return { saleId: sale.id, totalCents: sale.totalCents };
  }
}

/** A lista de Pedidos (abertos, ou os recebidos num dia). Tem nomes: auditada ANTES de devolver (ADR 0013). */
export class ListOrdersUseCase {
  constructor(private readonly deps: OrderDeps) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query:
      | { congregationId: string; view: 'open' }
      | { congregationId: string; view: 'received'; date: string },
  ): Promise<OrderView[]> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canRead(congregationId)) throw new CanteenAccessDeniedError();
    const found =
      query.view === 'open'
        ? await this.deps.orders.listOpen(
            context.organizationId,
            congregationId,
          )
        : await this.deps.orders.listReceivedOn(
            context.organizationId,
            congregationId,
            CalendarDate.parse(query.date, 'date'),
          );
    const result = await views(this.deps, context.organizationId, found);
    await this.deps.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'canteen.orders_listed',
      entity: 'canteen_order',
      entityId: null,
      metadata: { returned: result.length },
    });
    return result;
  }
}

/** Quantos pedidos abertos (a bolinha da barra): sem nomes, sem trilha. */
/** O resumo dos pedidos abertos: só números e a data do mais antigo, sem nomes (por isso não vai para a trilha). */
export interface OpenOrdersSummary {
  count: number;
  totalCents: number;
  oldestCreatedAt: string | null;
}

export class CountOpenOrdersUseCase {
  constructor(private readonly deps: OrderDeps) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string },
  ): Promise<OpenOrdersSummary> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canRead(congregationId)) throw new CanteenAccessDeniedError();
    // listOpen vem dos mais antigos para os mais novos.
    const open = await this.deps.orders.listOpen(
      context.organizationId,
      congregationId,
    );
    return {
      count: open.length,
      totalCents: open.reduce((sum, { order }) => sum + order.totalCents, 0),
      oldestCreatedAt: open[0]?.order.createdAt.toISOString() ?? null,
    };
  }
}
