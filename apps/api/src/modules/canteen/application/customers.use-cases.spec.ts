import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { CongregationId } from '../../../shared/domain/identifiers.js';
import { InMemoryAuditLog } from '../../../shared/testing/in-memory-audit-log.js';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import { SequentialIdGenerator } from '../../../shared/testing/sequential-id-generator.js';
import {
  CanteenAccessDeniedError,
  CustomerNotFoundError,
} from '../domain/errors.js';
import { anOrder, congId } from '../domain/testing/fixtures.js';
import { CustomerId } from '../domain/ids.js';
import { InMemoryCustomerRepository } from '../domain/testing/in-memory-canteen.repositories.js';
import {
  InMemoryOrderRepository,
  InMemorySaleRepository,
} from '../domain/testing/in-memory-sales.repositories.js';
import {
  CreateCustomerUseCase,
  DeleteCustomerUseCase,
  ListCustomersUseCase,
  SearchBuyersUseCase,
  UpdateCustomerUseCase,
} from './customers.use-cases.js';
import {
  access,
  cantina,
  context,
  members,
  readOnly,
} from './testing/canteen-test-bed.js';

function bed(audit: AuditLog = new InMemoryAuditLog()) {
  const customers = new InMemoryCustomerRepository();
  const orders = new InMemoryOrderRepository(new InMemorySaleRepository());
  const ids = new SequentialIdGenerator(700);
  const directory = {
    statusOf: (_: unknown, id: CongregationId) =>
      Promise.resolve(
        id === congId(1) || id === congId(2) ? ('ACTIVE' as const) : null,
      ),
    list: () => Promise.resolve([]),
  };
  return {
    audit,
    create: new CreateCustomerUseCase(customers, directory, ids, audit),
    update: new UpdateCustomerUseCase(customers, audit),
    orders,
    remove: new DeleteCustomerUseCase(customers, orders, audit),
    list: new ListCustomersUseCase(customers, audit),
    search: new SearchBuyersUseCase(customers, members, audit),
  };
}
const sede = { congregationId: congId(1) };

describe('clientes da Cantina (ADR 0033)', () => {
  it('cadastra, edita, lista e apaga; a trilha não guarda nome nem telefone', async () => {
    const b = bed();
    const lia = await b.create.execute(context, cantina, {
      ...sede,
      name: 'Lia Visitante',
      phone: '(27) 99999-1234',
    });
    expect(lia).toMatchObject({ name: 'Lia Visitante', phone: '27999991234' });
    await b.update.execute(context, cantina, lia.id, {
      name: 'Lia Souza',
      phone: null,
    });
    expect(await b.list.execute(context, cantina, sede)).toEqual([
      expect.objectContaining({ name: 'Lia Souza', phone: null }),
    ]);
    await b.remove.execute(context, cantina, lia.id);
    expect(await b.list.execute(context, cantina, sede)).toEqual([]);
    const trail = JSON.stringify((b.audit as InMemoryAuditLog).entries);
    expect(trail).not.toContain('Lia');
    expect(trail).not.toContain('99999');
  });

  it('quem só vê não cadastra; cliente de outra congregação é "não existe"', async () => {
    const b = bed();
    expect(
      await rejectionOf(() =>
        b.create.execute(context, readOnly, {
          ...sede,
          name: 'Lia',
          phone: null,
        }),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
    const north = await b.create.execute(context, access(null), {
      congregationId: congId(2),
      name: 'Rui',
      phone: null,
    });
    expect(
      await rejectionOf(() =>
        b.update.execute(context, cantina, north.id, {
          name: 'Rui',
          phone: null,
        }),
      ),
    ).toBeInstanceOf(CustomerNotFoundError);
  });

  it('busca única: membros primeiro, depois clientes, cada um com o seu tipo', async () => {
    const b = bed();
    await b.create.execute(context, cantina, {
      ...sede,
      name: 'Ana Lima',
      phone: '27999990000',
    });
    expect(
      await b.search.execute(context, cantina, { ...sede, search: 'ana' }),
    ).toEqual([
      expect.objectContaining({
        kind: 'member',
        name: 'Ana Souza',
        phone: null,
      }),
      expect.objectContaining({
        kind: 'customer',
        name: 'Ana Lima',
        phone: '27999990000',
      }),
    ]);
  });

  it('se a trilha falha, a lista e a busca não devolvem nada (ADR 0013)', async () => {
    const failing: AuditLog = {
      record: () => Promise.reject(new Error('trilha fora do ar')),
    };
    const b = bed(failing);
    expect(
      await rejectionOf(() => b.list.execute(context, cantina, sede)),
    ).toBeInstanceOf(Error);
    expect(
      await rejectionOf(() =>
        b.search.execute(context, cantina, { ...sede, search: 'ana' }),
      ),
    ).toBeInstanceOf(Error);
  });

  it('cliente com pedido não se apaga: vira "Cliente removido", sem telefone', async () => {
    const b = bed();
    const rui = await b.create.execute(context, cantina, {
      ...sede,
      name: 'Rui',
      phone: '27999990000',
    });
    await b.orders.add(
      anOrder(1, {
        buyer: { kind: 'customer', customerId: CustomerId.of(rui.id) },
      }),
    );
    await b.remove.execute(context, cantina, rui.id);
    expect(await b.list.execute(context, cantina, sede)).toEqual([
      expect.objectContaining({ name: 'Cliente removido', phone: null }),
    ]);
  });
});
