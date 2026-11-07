import { describe, expect, it } from 'vitest';
import type { RequestContext } from '../../../shared/application/request-context.js';
import {
  ActorId,
  type CongregationId,
} from '../../../shared/domain/identifiers.js';
import { InMemoryAuditLog } from '../../../shared/testing/in-memory-audit-log.js';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import { SequentialIdGenerator } from '../../../shared/testing/sequential-id-generator.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import {
  CanteenAccessDeniedError,
  CongregationUnavailableError,
  InsufficientStockError,
  NameInUseError,
  ProductNotFoundError,
} from '../domain/errors.js';
import { congId, orgId } from '../domain/testing/fixtures.js';
import {
  InMemoryProductRepository,
  InMemoryStockMovementRepository,
  InMemorySupplyRepository,
} from '../domain/testing/in-memory-canteen.repositories.js';
import {
  CreateProductUseCase,
  CreateSupplyUseCase,
  GetStockUseCase,
  ListCanteenCongregationsUseCase,
  ListProductsUseCase,
  RecordMovementUseCase,
  RemoveMovementUseCase,
  UpdateProductUseCase,
} from './catalog.use-cases.js';
import type { CanteenAccess } from './ports.js';

const context: RequestContext = {
  organizationId: orgId(1),
  actorId: ActorId.of(uuidFor(900)),
};

const access = (
  read: CongregationId[] | null,
  manage: CongregationId[] | null = read,
): CanteenAccess => ({
  readableCongregations: () => read,
  canRead: (c) => read === null || read.includes(c),
  canManage: (c) => manage === null || manage.includes(c),
  canSell: (c) => manage === null || manage.includes(c),
  canReadCash: (c) => read === null || read.includes(c),
});
const sede = access([congId(1)]);
const readOnly = access([congId(1)], []);

function bed() {
  const products = new InMemoryProductRepository();
  const supplies = new InMemorySupplyRepository();
  const movements = new InMemoryStockMovementRepository();
  const audit = new InMemoryAuditLog();
  const ids = new SequentialIdGenerator(100);
  // Congregações 1 (sede) e 2 ativas; a 3 inativa.
  const directory = {
    statusOf: (_: unknown, id: CongregationId) =>
      Promise.resolve(
        id === congId(3)
          ? ('INACTIVE' as const)
          : id === congId(1) || id === congId(2)
            ? ('ACTIVE' as const)
            : null,
      ),
    list: () =>
      Promise.resolve([
        {
          id: congId(1),
          name: 'Sede',
          status: 'ACTIVE' as const,
          isHeadquarters: true,
        },
        {
          id: congId(2),
          name: 'Norte',
          status: 'ACTIVE' as const,
          isHeadquarters: false,
        },
        {
          id: congId(3),
          name: 'Antiga',
          status: 'INACTIVE' as const,
          isHeadquarters: false,
        },
      ]),
  };
  return {
    audit,
    congregations: new ListCanteenCongregationsUseCase(directory),
    listProducts: new ListProductsUseCase(products),
    createProduct: new CreateProductUseCase(products, directory, ids, audit),
    updateProduct: new UpdateProductUseCase(products, audit),
    stock: new GetStockUseCase(supplies, movements),
    createSupply: new CreateSupplyUseCase(supplies, directory, ids, audit),
    move: new RecordMovementUseCase(supplies, movements, ids, audit),
    removeMovement: new RemoveMovementUseCase(movements, audit),
  };
}

describe('onde a pessoa atua', () => {
  it('só as congregações ativas que ela vê, com o nome (sem precisar de organization:read)', async () => {
    const b = bed();
    expect(await b.congregations.execute(context, sede)).toEqual([
      { id: congId(1), name: 'Sede', isHeadquarters: true },
    ]);
    expect(
      (await b.congregations.execute(context, access(null))).map((c) => c.name),
    ).toEqual(['Sede', 'Norte']);
  });

  it('para o caixa, as congregações cujo caixa ela consulta, mesmo sem ler a Cantina (o Tesoureiro)', async () => {
    const b = bed();
    const treasurer: CanteenAccess = {
      ...access([]),
      canReadCash: (c) => c === congId(2),
    };
    expect(await b.congregations.execute(context, treasurer)).toEqual([]);
    expect(await b.congregations.execute(context, treasurer, 'cash')).toEqual([
      { id: congId(2), name: 'Norte', isHeadquarters: false },
    ]);
  });
});

describe('cardápio', () => {
  it('cadastra, altera o preço e desativa; nome repetido é recusado; trilha sem nomes', async () => {
    const b = bed();
    const pastel = await b.createProduct.execute(context, sede, {
      congregationId: congId(1),
      name: 'Pastel',
      priceCents: 700,
    });
    expect(
      await rejectionOf(() =>
        b.createProduct.execute(context, sede, {
          congregationId: congId(1),
          name: 'PASTEL',
          priceCents: 100,
        }),
      ),
    ).toBeInstanceOf(NameInUseError);
    await b.updateProduct.execute(context, sede, pastel.id, {
      name: 'Pastel',
      priceCents: 800,
      active: false,
    });
    expect(
      await b.listProducts.execute(context, sede, {
        congregationId: congId(1),
      }),
    ).toEqual([expect.objectContaining({ priceCents: 800, active: false })]);
    expect(b.audit.entries.map((e) => e.action)).toEqual([
      'canteen.product_created',
      'canteen.product_updated',
    ]);
  });

  it('quem só vê não cadastra; congregação inativa recusa; de outra congregação é "não existe"', async () => {
    const b = bed();
    expect(
      await rejectionOf(() =>
        b.createProduct.execute(context, readOnly, {
          congregationId: congId(1),
          name: 'Bolo',
          priceCents: 400,
        }),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
    expect(
      await rejectionOf(() =>
        b.createProduct.execute(context, access(null), {
          congregationId: congId(3),
          name: 'Bolo',
          priceCents: 400,
        }),
      ),
    ).toBeInstanceOf(CongregationUnavailableError);
    const bolo = await b.createProduct.execute(context, access(null), {
      congregationId: congId(2),
      name: 'Bolo',
      priceCents: 400,
    });
    expect(
      await rejectionOf(() =>
        b.updateProduct.execute(context, sede, bolo.id, {
          name: 'Bolo',
          priceCents: 1,
          active: true,
        }),
      ),
    ).toBeInstanceOf(ProductNotFoundError);
    expect(
      await rejectionOf(() =>
        b.listProducts.execute(context, sede, { congregationId: congId(2) }),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
  });
});

describe('estoque', () => {
  async function withFlour() {
    const b = bed();
    const flour = await b.createSupply.execute(context, sede, {
      congregationId: congId(1),
      name: 'Farinha',
      unit: 'kg',
      costCents: 600,
      minimumMilli: 2_000,
    });
    const move = (
      reason: 'PURCHASE' | 'CONSUMPTION' | 'LOSS',
      quantityMilli: number,
      note: string | null = null,
    ) =>
      b.move.execute(context, sede, {
        supplyId: flour.id,
        reason,
        quantityMilli,
        note,
        date: '2026-10-29',
      });
    return { ...b, flour, move };
  }

  it('compra e consumo mudam o saldo; abaixo do mínimo, alerta', async () => {
    const b = await withFlour();
    await b.move('PURCHASE', 5_000);
    await b.move('CONSUMPTION', 3_500);
    const view = await b.stock.execute(context, sede, {
      congregationId: congId(1),
    });
    expect(view.supplies[0]).toMatchObject({
      balanceMilli: 1_500,
      belowMinimum: true,
    });
    expect(view.movements.map((m) => m.reason)).toEqual([
      'CONSUMPTION',
      'PURCHASE',
    ]);
  });

  it('saída maior que o saldo é recusada; desfazer a compra já consumida também', async () => {
    const b = await withFlour();
    const purchase = await b.move('PURCHASE', 5_000);
    expect(
      await rejectionOf(() => b.move('LOSS', 5_001, 'molhou')),
    ).toBeInstanceOf(InsufficientStockError);
    const use = await b.move('CONSUMPTION', 1_000);
    expect(
      await rejectionOf(() =>
        b.removeMovement.execute(context, sede, purchase.id),
      ),
    ).toBeInstanceOf(InsufficientStockError);
    await b.removeMovement.execute(context, sede, use.id);
    await b.removeMovement.execute(context, sede, purchase.id);
    expect(
      (await b.stock.execute(context, sede, { congregationId: congId(1) }))
        .supplies[0]?.balanceMilli,
    ).toBe(0);
  });
});
