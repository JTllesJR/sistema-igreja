import { describe, expect, it } from 'vitest';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import {
  ActorId,
  type CongregationId,
} from '../../../shared/domain/identifiers.js';
import { FixedClock } from '../../../shared/testing/fixed-clock.js';
import { InMemoryAuditLog } from '../../../shared/testing/in-memory-audit-log.js';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import { SequentialIdGenerator } from '../../../shared/testing/sequential-id-generator.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import {
  CanteenAccessDeniedError,
  CashSessionAlreadyOpenError,
  CashSessionNotFoundError,
  CongregationUnavailableError,
  CreditAlreadyPaidError,
  CreditRefusedError,
  MemberUnavailableError,
  PaymentExceedsDebtError,
  ProductUnavailableError,
} from '../domain/errors.js';
import {
  aProduct,
  congId,
  memberId,
  orgId,
} from '../domain/testing/fixtures.js';
import { InMemoryProductRepository } from '../domain/testing/in-memory-canteen.repositories.js';
import {
  InMemoryCashSessionRepository,
  InMemoryCreditLimitRepository,
  InMemoryCreditPaymentRepository,
  InMemorySaleRepository,
} from '../domain/testing/in-memory-sales.repositories.js';
import type { CanteenAccess, MemberDirectory } from './ports.js';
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
} from './sales.use-cases.js';

const context: RequestContext = {
  organizationId: orgId(1),
  actorId: ActorId.of(uuidFor(900)),
};

const access = (
  read: CongregationId[] | null,
  options: { manage?: CongregationId[]; sell?: CongregationId[] } = {},
): CanteenAccess => ({
  readableCongregations: () => read,
  canRead: (c) => read === null || read.includes(c),
  canManage: (c) => (options.manage ?? read ?? [c]).includes(c),
  canSell: (c) => (options.sell ?? read ?? [c]).includes(c),
});
/** A pessoa da Cantina da Sede: lê, cuida e vende só lá. */
const cantina = access([congId(1)]);
const readOnly = access([congId(1)], { manage: [], sell: [] });

// Membro 1 (Ana) e 2 (Bruno) são da igreja 1; o 3 foi anonimizado (não aparece na consulta mínima).
const people = [
  { id: memberId(1), fullName: 'Ana Souza', congregationId: congId(1) },
  { id: memberId(2), fullName: 'Bruno Lima', congregationId: congId(1) },
];
const members: MemberDirectory = {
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
const NOW = new Date('2026-11-02T02:30:00.000Z');

async function bed() {
  const sessions = new InMemoryCashSessionRepository();
  const sales = new InMemorySaleRepository();
  const payments = new InMemoryCreditPaymentRepository();
  const limits = new InMemoryCreditLimitRepository();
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

  const b = {
    audit,
    clock,
    limits,
    open: new OpenRegisterUseCase(sessions, directory, ids, clock, audit),
    register: new GetRegisterUseCase(sessions, sales, payments, members, audit),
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
    cancelSale: new CancelSaleUseCase(sales, payments, clock, audit),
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
    cancelPayment: new CancelPaymentUseCase(payments, clock, audit),
    setLimit: new SetCreditLimitUseCase(limits, directory, audit),
  };
  return b;
}

type Bed = Awaited<ReturnType<typeof bed>>;

const openOn = async (b: Bed, date = '2026-11-01') =>
  (
    await b.open.execute(context, cantina, {
      congregationId: congId(1),
      date,
      openingCents: 5000,
    })
  ).id;

const pastel = (quantity = 1) => [{ productId: aProduct(1).id, quantity }];

const credit = (b: Bed, sessionId: string, member = 1, quantity = 1) =>
  b.sell.execute(context, cantina, {
    sessionId,
    items: pastel(quantity),
    method: 'CREDIT',
    memberId: memberId(member),
  });

describe('abrir o caixa', () => {
  it('abre o dia do celular com troco; um por dia; trilha sem nada pessoal', async () => {
    const b = await bed();
    const id = await openOn(b);
    expect(await rejectionOf(() => openOn(b))).toBeInstanceOf(
      CashSessionAlreadyOpenError,
    );
    const view = await b.register.execute(context, cantina, {
      congregationId: congId(1),
      date: '2026-11-01',
    });
    expect(view.session).toEqual({
      id,
      date: '2026-11-01',
      openingCents: 5000,
    });
    expect(view.totals.cashInDrawerCents).toBe(5000);
    expect(b.audit.entries.at(-1)).toMatchObject({
      action: 'canteen.register_opened',
      metadata: { date: '2026-11-01', openingCents: 5000 },
    });
  });

  it('recusa data longe do relógio do servidor, congregação fora de uso e quem só lê', async () => {
    const b = await bed();
    expect(await rejectionOf(() => openOn(b, '2026-11-05'))).toBeInstanceOf(
      ValidationError,
    );
    expect(
      await rejectionOf(() =>
        b.open.execute(context, access(null), {
          congregationId: congId(3),
          date: '2026-11-01',
          openingCents: 0,
        }),
      ),
    ).toBeInstanceOf(CongregationUnavailableError);
    expect(
      await rejectionOf(() =>
        b.open.execute(context, readOnly, {
          congregationId: congId(1),
          date: '2026-11-01',
          openingCents: 0,
        }),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
  });

  it('dia sem caixa: a tela recebe "sem caixa" e totais zerados', async () => {
    const b = await bed();
    const view = await b.register.execute(context, cantina, {
      congregationId: congId(1),
      date: '2026-11-01',
    });
    expect(view.session).toBeNull();
    expect(view.totals.salesCents).toEqual({
      CASH: 0,
      PIX: 0,
      CARD: 0,
      CREDIT: 0,
    });
  });
});

describe('vender', () => {
  it('o preço vem do cardápio; os totais separam as formas; a gaveta soma troco e dinheiro', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    const sale = await b.sell.execute(context, cantina, {
      sessionId,
      items: [
        { productId: aProduct(1).id, quantity: 2 },
        { productId: aProduct(2).id, quantity: 1 },
      ],
      method: 'CASH',
      memberId: null,
    });
    expect(sale.totalCents).toBe(1900);
    await b.sell.execute(context, cantina, {
      sessionId,
      items: pastel(),
      method: 'PIX',
      memberId: null,
    });
    const view = await b.register.execute(context, cantina, {
      congregationId: congId(1),
      date: '2026-11-01',
    });
    expect(view.totals.salesCents).toEqual({
      CASH: 1900,
      PIX: 700,
      CARD: 0,
      CREDIT: 0,
    });
    expect(view.totals.cashInDrawerCents).toBe(5000 + 1900);
    expect(view.sales[0]?.items).toEqual([
      { productId: aProduct(1).id, quantity: 2, unitPriceCents: 700 },
      { productId: aProduct(2).id, quantity: 1, unitPriceCents: 500 },
    ]);
  });

  it('recusa produto fora do cardápio, de outra congregação ou inexistente', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    for (const product of [aProduct(3), aProduct(4), aProduct(99)]) {
      expect(
        await rejectionOf(() =>
          b.sell.execute(context, cantina, {
            sessionId,
            items: [{ productId: product.id, quantity: 1 }],
            method: 'CASH',
            memberId: null,
          }),
        ),
      ).toBeInstanceOf(ProductUnavailableError);
    }
  });

  it('quem só lê não vende; caixa de outra congregação "não existe"', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    const sell = (who: CanteenAccess) => () =>
      b.sell.execute(context, who, {
        sessionId,
        items: pastel(),
        method: 'CASH',
        memberId: null,
      });
    expect(await rejectionOf(sell(readOnly))).toBeInstanceOf(
      CanteenAccessDeniedError,
    );
    expect(await rejectionOf(sell(access([congId(2)])))).toBeInstanceOf(
      CashSessionNotFoundError,
    );
  });
});

describe('fiado', () => {
  it('só para membro da igreja; a trilha leva valor e forma, nunca o membro', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    expect(await rejectionOf(() => credit(b, sessionId, 3))).toBeInstanceOf(
      MemberUnavailableError,
    );
    await credit(b, sessionId, 1, 2);
    const entry = b.audit.entries.at(-1);
    expect(entry).toMatchObject({
      action: 'canteen.sale_recorded',
      metadata: { totalCents: 1400, method: 'CREDIT' },
    });
    expect(JSON.stringify(entry)).not.toContain(memberId(1));
  });

  it('a regra do mês usa o dia do caixa: 30 dias passa, 31 recusa com quanto e desde quando', async () => {
    const b = await bed();
    // Caixas antigos, gravados direto (o relógio de hoje não deixaria abri-los).
    b.clock.advance(-31 * 86_400_000);
    const october = await openOn(b, '2026-10-01');
    await credit(b, october, 1);
    b.clock.advance(30 * 86_400_000);
    const day31 = await openOn(b, '2026-10-31');
    await credit(b, day31, 1);
    b.clock.advance(86_400_000);
    const nov1 = await openOn(b, '2026-11-01');
    const refused = await rejectionOf(() => credit(b, nov1, 1));
    expect(refused).toBeInstanceOf(CreditRefusedError);
    expect((refused as Error).message).toContain(
      'R$ 14,00 em aberto desde 01/10/2026',
    );
    // À vista continua liberado, e outro membro não é afetado.
    await b.sell.execute(context, cantina, {
      sessionId: nov1,
      items: pastel(),
      method: 'CASH',
      memberId: null,
    });
    await credit(b, nov1, 2);
    // Pagou o mais antigo: a pendência passa a ser a de 31/10, e o fiado volta.
    await b.receive.execute(context, cantina, {
      sessionId: nov1,
      memberId: memberId(1),
      amountCents: 700,
      method: 'PIX',
    });
    await credit(b, nov1, 1);
  });

  it('o limite da congregação conta a dívida mais a venda; zero desliga; null tira', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    await b.setLimit.execute(context, cantina, {
      congregationId: congId(1),
      limitCents: 1400,
    });
    await credit(b, sessionId, 1, 2);
    expect(await rejectionOf(() => credit(b, sessionId, 1))).toBeInstanceOf(
      CreditRefusedError,
    );
    await b.setLimit.execute(context, cantina, {
      congregationId: congId(1),
      limitCents: 0,
    });
    expect(
      ((await rejectionOf(() => credit(b, sessionId, 2))) as Error).message,
    ).toContain('desligado');
    await b.setLimit.execute(context, cantina, {
      congregationId: congId(1),
      limitCents: null,
    });
    await credit(b, sessionId, 1, 10);
  });

  it('definir o limite é de quem cuida da Cantina; valor negativo é recusado', async () => {
    const b = await bed();
    const set = (who: CanteenAccess, limitCents: number | null) => () =>
      b.setLimit.execute(context, who, {
        congregationId: congId(1),
        limitCents,
      });
    expect(await rejectionOf(set(readOnly, 100))).toBeInstanceOf(
      CanteenAccessDeniedError,
    );
    expect(await rejectionOf(set(cantina, -1))).toBeInstanceOf(ValidationError);
  });

  it('receber: até a dívida; cancelar o recebimento devolve a dívida', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    await credit(b, sessionId, 1, 2);
    const receive = (amountCents: number) =>
      b.receive.execute(context, cantina, {
        sessionId,
        memberId: memberId(1),
        amountCents,
        method: 'CASH',
      });
    expect(await rejectionOf(() => receive(1401))).toBeInstanceOf(
      PaymentExceedsDebtError,
    );
    const paid = await receive(1000);
    const debt = async () =>
      (
        await b.credit.execute(context, cantina, {
          congregationId: congId(1),
          memberId: memberId(1),
        })
      ).debtCents;
    expect(await debt()).toBe(400);
    const view = await b.register.execute(context, cantina, {
      congregationId: congId(1),
      date: '2026-11-01',
    });
    expect(view.totals.receivedCents.CASH).toBe(1000);
    expect(view.totals.cashInDrawerCents).toBe(5000 + 1000);

    await b.cancelPayment.execute(context, cantina, {
      id: paid.id,
      reason: 'contou errado',
    });
    expect(await debt()).toBe(1400);
  });

  it('cancelar venda fiada já paga é recusado; cancelado o recebimento, passa', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    const sale = await credit(b, sessionId, 1);
    const paid = await b.receive.execute(context, cantina, {
      sessionId,
      memberId: memberId(1),
      amountCents: 700,
      method: 'PIX',
    });
    const cancel = () =>
      b.cancelSale.execute(context, cantina, {
        id: sale.id,
        reason: 'era à vista',
      });
    expect(await rejectionOf(cancel)).toBeInstanceOf(CreditAlreadyPaidError);
    await b.cancelPayment.execute(context, cantina, {
      id: paid.id,
      reason: 'era à vista',
    });
    await cancel();
    const view = await b.register.execute(context, cantina, {
      congregationId: congId(1),
      date: '2026-11-01',
    });
    expect(view.totals.salesCents.CREDIT).toBe(0);
    expect(view.sales[0]?.cancelled?.reason).toBe('era à vista');
  });

  it('devedores: quem deve há mais tempo primeiro, com o nome; leitura auditada só com a contagem', async () => {
    const b = await bed();
    b.clock.advance(-86_400_000);
    const oct31 = await openOn(b, '2026-10-31');
    await credit(b, oct31, 2);
    b.clock.advance(86_400_000);
    const nov1 = await openOn(b, '2026-11-01');
    await credit(b, nov1, 1, 3);
    await b.sell.execute(context, cantina, {
      sessionId: nov1,
      items: pastel(),
      method: 'CASH',
      memberId: null,
    });

    const listed = await b.debtors.execute(context, cantina, {
      congregationId: congId(1),
    });
    expect(listed).toEqual({
      limitCents: null,
      debtors: [
        {
          memberId: memberId(2),
          fullName: 'Bruno Lima',
          debtCents: 700,
          oldestOpenDate: '2026-10-31',
        },
        {
          memberId: memberId(1),
          fullName: 'Ana Souza',
          debtCents: 2100,
          oldestOpenDate: '2026-11-01',
        },
      ],
    });
    expect(b.audit.entries.at(-1)).toEqual(
      expect.objectContaining({
        action: 'canteen.debtors_read',
        metadata: { returned: 2 },
      }),
    );
  });

  it('se a trilha falha, nenhum nome sai (ADR 0013)', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    await credit(b, sessionId, 1);
    b.audit.failWith = new Error('trilha fora do ar');
    expect(
      await rejectionOf(() =>
        b.debtors.execute(context, cantina, { congregationId: congId(1) }),
      ),
    ).toEqual(new Error('trilha fora do ar'));
    expect(
      await rejectionOf(() =>
        b.search.execute(context, cantina, {
          congregationId: congId(1),
          search: 'an',
        }),
      ),
    ).toEqual(new Error('trilha fora do ar'));
  });

  it('a busca do fiado é de quem vende, na congregação, com 2 letras ou mais', async () => {
    const b = await bed();
    expect(
      await b.search.execute(context, cantina, {
        congregationId: congId(1),
        search: 'ana',
      }),
    ).toEqual([{ id: memberId(1), fullName: 'Ana Souza' }]);
    expect(
      await rejectionOf(() =>
        b.search.execute(context, readOnly, {
          congregationId: congId(1),
          search: 'ana',
        }),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
    expect(
      await rejectionOf(() =>
        b.search.execute(context, cantina, {
          congregationId: congId(1),
          search: 'a',
        }),
      ),
    ).toBeInstanceOf(ValidationError);
  });

  it('o extrato do membro traz fiados e recebimentos em ordem, com os cancelados marcados', async () => {
    const b = await bed();
    const sessionId = await openOn(b);
    const first = await credit(b, sessionId, 1);
    b.clock.advance(60_000);
    await credit(b, sessionId, 1, 2);
    b.clock.advance(60_000);
    await b.cancelSale.execute(context, cantina, {
      id: first.id,
      reason: 'duplicada',
    });
    b.clock.advance(60_000);
    await b.receive.execute(context, cantina, {
      sessionId,
      memberId: memberId(1),
      amountCents: 500,
      method: 'CARD',
    });
    const view = await b.credit.execute(context, cantina, {
      congregationId: congId(1),
      memberId: memberId(1),
    });
    expect(view).toMatchObject({
      fullName: 'Ana Souza',
      debtCents: 1400 - 500,
      oldestOpenDate: '2026-11-01',
    });
    expect(
      view.entries.map((e) => [e.kind, e.amountCents, e.cancelled !== null]),
    ).toEqual([
      ['SALE', 700, true],
      ['SALE', 1400, false],
      ['PAYMENT', 500, false],
    ]);
  });
});
