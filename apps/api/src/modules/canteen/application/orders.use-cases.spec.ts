import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../../shared/application/audit-log.js';
import { FixedClock } from '../../../shared/testing/fixed-clock.js';
import { InMemoryAuditLog } from '../../../shared/testing/in-memory-audit-log.js';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import { SequentialIdGenerator } from '../../../shared/testing/sequential-id-generator.js';
import {
  CashSessionNotFoundError,
  OrderAlreadyReceivedError,
} from '../domain/errors.js';
import {
  aProduct,
  aSession,
  memberId,
  orgId,
} from '../domain/testing/fixtures.js';
import {
  InMemoryCustomerRepository,
  InMemoryProductRepository,
} from '../domain/testing/in-memory-canteen.repositories.js';
import {
  InMemoryCashSessionRepository,
  InMemoryCreditLimitRepository,
  InMemoryCreditPaymentRepository,
  InMemoryOrderRepository,
  InMemorySaleRepository,
} from '../domain/testing/in-memory-sales.repositories.js';
import {
  CancelOrderUseCase,
  CountOpenOrdersUseCase,
  CreateOrderUseCase,
  ListOrdersUseCase,
  ReceiveOrderUseCase,
  UpdateOrderUseCase,
} from './orders.use-cases.js';
import { cantina, context, members, NOW } from './testing/canteen-test-bed.js';

async function bed(audit: AuditLog = new InMemoryAuditLog()) {
  const sessions = new InMemoryCashSessionRepository();
  const sales = new InMemorySaleRepository();
  const orders = new InMemoryOrderRepository(sales);
  const products = new InMemoryProductRepository();
  const customers = new InMemoryCustomerRepository();
  const deps = {
    orders,
    sessions,
    sales,
    payments: new InMemoryCreditPaymentRepository(),
    limits: new InMemoryCreditLimitRepository(),
    products,
    customers,
    members,
    ids: new SequentialIdGenerator(800),
    clock: new FixedClock(NOW),
    audit,
  };
  // Ontem (01/11) e hoje (02/11), os dois abertos; pastel R$ 7 e refri R$ 5 na Sede.
  await sessions.add(aSession(1, '2026-11-01'));
  await sessions.add(aSession(2, '2026-11-02'));
  await products.add(aProduct(1, 'Pastel', 700));
  await products.add(aProduct(2, 'Refri', 500));
  return {
    ...deps,
    create: new CreateOrderUseCase(deps),
    update: new UpdateOrderUseCase(deps),
    cancel: new CancelOrderUseCase(deps),
    list: new ListOrdersUseCase(deps),
    count: new CountOpenOrdersUseCase(deps),
    receive: new ReceiveOrderUseCase(deps),
  };
}

const yesterday = aSession(1, '2026-11-01').id;
const today = aSession(2, '2026-11-02').id;
const pastel = aProduct(1, 'Pastel', 700).id;
const refri = aProduct(2, 'Refri', 500).id;
const lia = { kind: 'name' as const, name: 'Lia Visitante' };

describe('pedidos da Cantina (ADR 0033)', () => {
  it('o resumo dos abertos (a tela inicial e a bolinha): quantos, quanto e o mais antigo, sem nomes', async () => {
    const b = await bed();
    const first = await b.create.execute(context, cantina, {
      sessionId: today,
      buyer: lia,
      items: [{ productId: pastel, quantity: 2 }],
    });
    await b.create.execute(context, cantina, {
      sessionId: today,
      buyer: lia,
      items: [{ productId: refri, quantity: 1 }],
    });
    const cancelled = await b.create.execute(context, cantina, {
      sessionId: today,
      buyer: lia,
      items: [{ productId: refri, quantity: 3 }],
    });
    await b.cancel.execute(context, cantina, cancelled.id);
    expect(
      await b.count.execute(context, cantina, {
        congregationId: first.congregationId,
      }),
    ).toEqual({
      count: 2,
      totalCents: 1900,
      oldestCreatedAt: NOW.toISOString(),
    });
  });

  it('cria com o preço do cardápio; sem caixa aberto, recusa', async () => {
    const b = await bed();
    const order = await b.create.execute(context, cantina, {
      sessionId: today,
      buyer: lia,
      items: [{ productId: pastel, quantity: 2 }],
    });
    expect(order).toMatchObject({
      number: 1,
      status: 'OPEN',
      totalCents: 1400,
      buyer: { kind: 'name', name: 'Lia Visitante' },
    });
    expect(
      await rejectionOf(() =>
        b.create.execute(context, cantina, {
          sessionId: '00000000-0000-4000-8000-0000000000ff',
          buyer: lia,
          items: [{ productId: pastel, quantity: 1 }],
        }),
      ),
    ).toBeInstanceOf(CashSessionNotFoundError);
  });

  it('editar mantém o preço guardado dos itens que ficaram; o novo entra com o preço de agora', async () => {
    const b = await bed();
    const order = await b.create.execute(context, cantina, {
      sessionId: today,
      buyer: lia,
      items: [{ productId: pastel, quantity: 1 }],
    });
    const product = (await b.products.findById(orgId(), pastel))!;
    product.update({ name: 'Pastel', priceCents: 900, active: true });
    await b.products.save(product);
    const edited = await b.update.execute(context, cantina, order.id, {
      items: [
        { productId: pastel, quantity: 2 },
        { productId: refri, quantity: 1 },
      ],
    });
    expect(edited.totalCents).toBe(2 * 700 + 500);
  });

  it('pedido de ontem recebido hoje: o dinheiro entra no caixa de hoje; não recebe nem muda de novo', async () => {
    const b = await bed();
    const order = await b.create.execute(context, cantina, {
      sessionId: yesterday,
      buyer: lia,
      items: [{ productId: pastel, quantity: 1 }],
    });
    const { saleId } = await b.receive.execute(context, cantina, order.id, {
      sessionId: today,
      method: 'CASH',
    });
    expect((await b.sales.findById(orgId(), saleId as never))?.date.value).toBe(
      '2026-11-02',
    );
    expect(
      await b.count.execute(context, cantina, {
        congregationId: order.congregationId,
      }),
    ).toEqual({ count: 0, totalCents: 0, oldestCreatedAt: null });
    expect(
      await rejectionOf(() =>
        b.receive.execute(context, cantina, order.id, {
          sessionId: today,
          method: 'PIX',
        }),
      ),
    ).toBeInstanceOf(OrderAlreadyReceivedError);
    expect(
      await rejectionOf(() =>
        b.update.execute(context, cantina, order.id, {
          items: [{ productId: refri, quantity: 1 }],
        }),
      ),
    ).toBeInstanceOf(OrderAlreadyReceivedError);
  });

  it('fiado só para membro; produto que saiu do cardápio não impede receber', async () => {
    const b = await bed();
    const named = await b.create.execute(context, cantina, {
      sessionId: today,
      buyer: lia,
      items: [{ productId: pastel, quantity: 1 }],
    });
    expect(
      await rejectionOf(() =>
        b.receive.execute(context, cantina, named.id, {
          sessionId: today,
          method: 'CREDIT',
        }),
      ),
    ).toMatchObject({ field: 'method' });

    const ana = await b.create.execute(context, cantina, {
      sessionId: today,
      buyer: { kind: 'member', id: memberId(1) },
      items: [{ productId: pastel, quantity: 1 }],
    });
    const product = (await b.products.findById(orgId(), pastel))!;
    product.update({ name: 'Pastel', priceCents: 700, active: false });
    await b.products.save(product);
    await b.receive.execute(context, cantina, ana.id, {
      sessionId: today,
      method: 'CREDIT',
    });
    const [listed] = await b.list.execute(context, cantina, {
      congregationId: ana.congregationId,
      view: 'received',
      date: '2026-11-02',
    });
    expect(listed).toMatchObject({
      status: 'RECEIVED',
      buyer: { kind: 'member', name: 'Ana Souza' },
      items: [expect.objectContaining({ available: false })],
    });
  });

  it('nome digitado com "salvar" vira cliente da Cantina; cancelar tira dos abertos', async () => {
    const b = await bed();
    const order = await b.create.execute(context, cantina, {
      sessionId: today,
      buyer: {
        kind: 'name',
        name: 'Rui Novo',
        save: true,
        phone: '27999990000',
      },
      items: [{ productId: refri, quantity: 1 }],
    });
    expect(order.buyer).toMatchObject({ kind: 'customer', name: 'Rui Novo' });
    await b.cancel.execute(context, cantina, order.id);
    expect(
      await b.list.execute(context, cantina, {
        congregationId: order.congregationId,
        view: 'open',
      }),
    ).toEqual([]);
  });

  it('se a trilha falha, a lista de pedidos não devolve nada (ADR 0013)', async () => {
    const failing: AuditLog = {
      record: () => Promise.reject(new Error('trilha fora do ar')),
    };
    const b = await bed(failing);
    expect(
      await rejectionOf(() =>
        b.list.execute(context, cantina, {
          congregationId: aSession(2).congregationId,
          view: 'open',
        }),
      ),
    ).toBeInstanceOf(Error);
  });
});
