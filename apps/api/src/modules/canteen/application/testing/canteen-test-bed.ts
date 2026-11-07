import type { RequestContext } from '../../../../shared/application/request-context.js';
import {
  ActorId,
  type CongregationId,
} from '../../../../shared/domain/identifiers.js';
import { FixedClock } from '../../../../shared/testing/fixed-clock.js';
import { InMemoryAuditLog } from '../../../../shared/testing/in-memory-audit-log.js';
import { SequentialIdGenerator } from '../../../../shared/testing/sequential-id-generator.js';
import { uuidFor } from '../../../../shared/testing/uuid-for.js';
import {
  aProduct,
  congId,
  memberId,
  orgId,
} from '../../domain/testing/fixtures.js';
import { InMemoryProductRepository } from '../../domain/testing/in-memory-canteen.repositories.js';
import {
  InMemoryCashEntryRepository,
  InMemoryCashSessionRepository,
  InMemoryCreditLimitRepository,
  InMemoryCreditPaymentRepository,
  InMemorySaleRepository,
} from '../../domain/testing/in-memory-sales.repositories.js';
import {
  CloseRegisterUseCase,
  GetSalesReportUseCase,
  ListRegistersUseCase,
  RecordCashEntryUseCase,
  ReverseCashEntryUseCase,
} from '../cash.use-cases.js';
import type { CanteenAccess, MemberDirectory } from '../ports.js';
import {
  CancelPaymentUseCase,
  CancelSaleUseCase,
  GetMemberCreditUseCase,
  GetRegisterUseCase,
  ListDebtorsUseCase,
  OpenRegisterUseCase,
  ReceivePaymentUseCase,
  SearchCanteenMembersUseCase,
  SellUseCase,
  SetCreditLimitUseCase,
} from '../sales.use-cases.js';

/** O ambiente dos testes do caixa e do fiado da Cantina: repositórios em memória, membros, relógio e os casos de uso. */

export const context: RequestContext = {
  organizationId: orgId(1),
  actorId: ActorId.of(uuidFor(900)),
};

export const access = (
  read: CongregationId[] | null,
  options: {
    manage?: CongregationId[];
    sell?: CongregationId[];
    cash?: CongregationId[];
  } = {},
): CanteenAccess => ({
  readableCongregations: () => read,
  canRead: (c) => read === null || read.includes(c),
  canManage: (c) => (options.manage ?? read ?? [c]).includes(c),
  canSell: (c) => (options.sell ?? read ?? [c]).includes(c),
  canReadCash: (c) => (options.cash ?? read ?? [c]).includes(c),
});
/** A pessoa da Cantina da Sede: lê, cuida e vende só lá. */
export const cantina = access([congId(1)]);
export const readOnly = access([congId(1)], { manage: [], sell: [] });

// Membro 1 (Ana) e 2 (Bruno) são da igreja 1; o 3 foi anonimizado (não aparece na consulta mínima).
const people = [
  { id: memberId(1), fullName: 'Ana Souza', congregationId: congId(1) },
  { id: memberId(2), fullName: 'Bruno Lima', congregationId: congId(1) },
];
export const members: MemberDirectory = {
  findMany: (_org, ids) =>
    Promise.resolve(people.filter((p) => ids.includes(p.id))),
  search: (_org, criteria) =>
    Promise.resolve(
      people.filter((p) =>
        p.fullName.toLowerCase().includes((criteria.term ?? '').toLowerCase()),
      ),
    ),
};

// Às 23h30 de 01/11 em Brasília já é 02/11 em UTC: o caixa do dia 01 ainda abre.
export const NOW = new Date('2026-11-02T02:30:00.000Z');

export async function bed() {
  const sessions = new InMemoryCashSessionRepository();
  const sales = new InMemorySaleRepository();
  const payments = new InMemoryCreditPaymentRepository();
  const limits = new InMemoryCreditLimitRepository();
  const entries = new InMemoryCashEntryRepository();
  const products = new InMemoryProductRepository();
  const audit = new InMemoryAuditLog();
  const ids = new SequentialIdGenerator(500);
  const clock = new FixedClock(NOW);
  const directory = {
    statusOf: (_: unknown, id: CongregationId) =>
      Promise.resolve(
        id === congId(1) || id === congId(2) ? ('ACTIVE' as const) : null,
      ),
    list: () => Promise.resolve([]),
  };
  // Cardápio: pastel R$ 7,00 e refri R$ 5,00 na Sede; um suco fora de venda; um bolo da Norte.
  await products.add(aProduct(1, 'Pastel', 700));
  await products.add(aProduct(2, 'Refri', 500));
  const juice = aProduct(3, 'Suco', 600);
  await products.add(juice);
  const stored = (await products.findById(orgId(), juice.id))!;
  stored.update({ name: 'Suco', priceCents: 600, active: false });
  await products.save(stored);
  await products.add(aProduct(4, 'Bolo', 400, { congregation: 2 }));

  return {
    audit,
    clock,
    limits,
    open: new OpenRegisterUseCase(sessions, directory, ids, clock, audit),
    register: new GetRegisterUseCase(
      sessions,
      sales,
      payments,
      entries,
      members,
      audit,
    ),
    sell: new SellUseCase(
      sessions,
      sales,
      payments,
      products,
      limits,
      members,
      ids,
      clock,
      audit,
    ),
    cancelSale: new CancelSaleUseCase(sessions, sales, payments, clock, audit),
    search: new SearchCanteenMembersUseCase(members, audit),
    debtors: new ListDebtorsUseCase(sales, payments, limits, members, audit),
    credit: new GetMemberCreditUseCase(sales, payments, limits, members, audit),
    receive: new ReceivePaymentUseCase(
      sessions,
      sales,
      payments,
      ids,
      clock,
      audit,
    ),
    cancelPayment: new CancelPaymentUseCase(sessions, payments, clock, audit),
    setLimit: new SetCreditLimitUseCase(limits, directory, audit),
    record: new RecordCashEntryUseCase(sessions, entries, ids, clock, audit),
    reverse: new ReverseCashEntryUseCase(sessions, entries, ids, clock, audit),
    close: new CloseRegisterUseCase(
      sessions,
      sales,
      payments,
      entries,
      clock,
      audit,
    ),
    registers: new ListRegistersUseCase(sessions, sales, payments, entries),
    report: new GetSalesReportUseCase(sales, products),
  };
}

export type Bed = Awaited<ReturnType<typeof bed>>;

export const openOn = async (b: Bed, date = '2026-11-01') =>
  (
    await b.open.execute(context, cantina, {
      congregationId: congId(1),
      date,
      openingCents: 5000,
    })
  ).id;

export const pastel = (quantity = 1) => [
  { productId: aProduct(1).id, quantity },
];

export const credit = (b: Bed, sessionId: string, member = 1, quantity = 1) =>
  b.sell.execute(context, cantina, {
    sessionId,
    items: pastel(quantity),
    method: 'CREDIT',
    memberId: memberId(member),
  });
