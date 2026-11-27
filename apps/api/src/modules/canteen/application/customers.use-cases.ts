import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import type {
  CustomerRepository,
  OrderRepository,
} from '../domain/canteen.repositories.js';
import { Customer } from '../domain/customers.js';
import {
  CanteenAccessDeniedError,
  CongregationUnavailableError,
  CustomerNotFoundError,
} from '../domain/errors.js';
import { CustomerId } from '../domain/ids.js';
import { audited } from './catalog.use-cases.js';
import type {
  CanteenAccess,
  CongregationDirectory,
  MemberDirectory,
} from './ports.js';

/** Quantos de cada tipo a busca única devolve; a lista de clientes, até 100. */
const MAX_BUYERS = 20;
const MAX_LIST = 100;

export interface CustomerView {
  id: string;
  congregationId: string;
  name: string;
  phone: string | null;
}

const toView = (c: Customer): CustomerView => ({
  id: c.id,
  congregationId: c.congregationId,
  name: c.name,
  phone: c.phone,
});

/** Quem compra, no pedido (ADR 0033): um membro ou um cliente da Cantina. */
export interface BuyerView {
  kind: 'member' | 'customer';
  id: string;
  name: string;
  phone: string | null;
}

/** A congregação existe, está ativa e a pessoa vende nela (cadastrar cliente é coisa de quem atende o balcão). */
async function sellable(
  directory: CongregationDirectory,
  context: RequestContext,
  access: CanteenAccess,
  raw: string,
): Promise<CongregationId> {
  const congregationId = CongregationId.of(raw);
  if (!access.canSell(congregationId)) throw new CanteenAccessDeniedError();
  const status = await directory.statusOf(
    context.organizationId,
    congregationId,
  );
  if (status !== 'ACTIVE') throw new CongregationUnavailableError();
  return congregationId;
}

/** O cliente que a pessoa pode mudar; senão, "não existe" (se nem vê) ou "sem permissão". */
async function changeable(
  customers: CustomerRepository,
  context: RequestContext,
  access: CanteenAccess,
  id: string,
): Promise<Customer> {
  const customer = await customers.findById(
    context.organizationId,
    CustomerId.of(id),
  );
  if (!customer || !access.canRead(customer.congregationId)) {
    throw new CustomerNotFoundError();
  }
  if (!access.canSell(customer.congregationId)) {
    throw new CanteenAccessDeniedError();
  }
  return customer;
}

export class CreateCustomerUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly directory: CongregationDirectory,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    command: { congregationId: string; name: string; phone: string | null },
  ): Promise<CustomerView> {
    const congregationId = await sellable(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const customer = Customer.create({
      id: CustomerId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      name: command.name,
      phone: command.phone,
    });
    await this.customers.add(customer);
    await audited(
      this.audit,
      context,
      'canteen.customer_created',
      'canteen_customer',
      customer.id,
    );
    return toView(customer);
  }
}

export class UpdateCustomerUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    id: string,
    command: { name: string; phone: string | null },
  ): Promise<CustomerView> {
    const customer = await changeable(this.customers, context, access, id);
    customer.update(command);
    await this.customers.save(customer);
    await audited(
      this.audit,
      context,
      'canteen.customer_updated',
      'canteen_customer',
      customer.id,
    );
    return toView(customer);
  }
}

/**
 * Tira o cliente (LGPD: a pessoa pode pedir para sair). Sem pedido, apaga de vez; com pedido (o histórico precisa dele),
 * anonimiza: o nome vira "Cliente removido" e o telefone some, como nos membros.
 */
export class DeleteCustomerUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly orders: OrderRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    id: string,
  ): Promise<void> {
    const customer = await changeable(this.customers, context, access, id);
    if (await this.orders.hasCustomer(context.organizationId, customer.id)) {
      customer.update({ name: 'Cliente removido', phone: null });
      await this.customers.save(customer);
      await audited(
        this.audit,
        context,
        'canteen.customer_anonymized',
        'canteen_customer',
        customer.id,
      );
      return;
    }
    await this.customers.remove(context.organizationId, customer.id);
    await audited(
      this.audit,
      context,
      'canteen.customer_deleted',
      'canteen_customer',
      customer.id,
    );
  }
}

/** A lista de clientes da congregação. Dado pessoal: audita ANTES de devolver (se a trilha falha, nada sai, ADR 0013). */
export class ListCustomersUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string; search?: string | undefined },
  ): Promise<CustomerView[]> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canRead(congregationId)) throw new CanteenAccessDeniedError();
    const term = query.search?.trim() || null;
    const found = await this.customers.search(
      context.organizationId,
      congregationId,
      term,
      MAX_LIST,
    );
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'canteen.customers_listed',
      entity: 'canteen_customer',
      entityId: null,
      metadata: { returned: found.length },
    });
    return found.map(toView);
  }
}

/**
 * A busca única do pedido (ADR 0033): membros (pela consulta mínima do `members`, ADR 0001) e clientes da Cantina, na mesma
 * lista; membros primeiro. Uma entrada só na trilha, com as contagens, antes de devolver.
 */
export class SearchBuyersUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CanteenAccess,
    query: { congregationId: string; search: string },
  ): Promise<BuyerView[]> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canSell(congregationId)) throw new CanteenAccessDeniedError();
    const search = query.search.trim();
    if (search.length < 2 || search.length > 100) {
      throw new ValidationError(
        'search',
        'A busca deve ter entre 2 e 100 caracteres.',
      );
    }
    const [members, customers] = await Promise.all([
      this.members.search(context.organizationId, {
        congregationIds: [congregationId],
        term: search,
        limit: MAX_BUYERS,
      }),
      this.customers.search(
        context.organizationId,
        congregationId,
        search,
        MAX_BUYERS,
      ),
    ]);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'canteen.buyers_searched',
      entity: 'canteen_customer',
      entityId: null,
      metadata: { members: members.length, customers: customers.length },
    });
    return [
      ...members.map((m): BuyerView => ({
        kind: 'member',
        id: m.id,
        name: m.fullName,
        phone: null,
      })),
      ...customers.map((c): BuyerView => ({
        kind: 'customer',
        id: c.id,
        name: c.name,
        phone: c.phone,
      })),
    ];
  }
}
