import { describe, expect, it } from 'vitest';
import { InMemoryFileStorage } from '../../files/testing/in-memory-file-storage.js';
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
  CategoryInUseError,
  CategoryNotFoundError,
  CongregationUnavailableError,
  InsufficientStockError,
  NameInUseError,
  ProductNotFoundError,
} from '../domain/errors.js';
import { congId, orgId } from '../domain/testing/fixtures.js';
import {
  InMemoryCategoryRepository,
  InMemoryProductRepository,
  InMemoryStockMovementRepository,
  InMemorySupplyRepository,
} from '../domain/testing/in-memory-canteen.repositories.js';
import {
  CreateCategoryUseCase,
  CreateProductUseCase,
  DeleteCategoryUseCase,
  GetProductPhotoUseCase,
  ListCategoriesUseCase,
  RemoveProductPhotoUseCase,
  SetProductPhotoUseCase,
  UpdateCategoryUseCase,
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
  const categories = new InMemoryCategoryRepository();
  const files = new InMemoryFileStorage();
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
    files,
    listCategories: new ListCategoriesUseCase(categories, products),
    createCategory: new CreateCategoryUseCase(
      categories,
      directory,
      ids,
      audit,
    ),
    updateCategory: new UpdateCategoryUseCase(categories, audit),
    deleteCategory: new DeleteCategoryUseCase(categories, products, audit),
    setPhoto: new SetProductPhotoUseCase(products, files, ids, audit),
    removePhoto: new RemoveProductPhotoUseCase(products, files, audit),
    getPhoto: new GetProductPhotoUseCase(products, files),
    congregations: new ListCanteenCongregationsUseCase(directory),
    listProducts: new ListProductsUseCase(products),
    createProduct: new CreateProductUseCase(products, directory, ids, audit),
    updateProduct: new UpdateProductUseCase(products, categories, audit),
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

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);

describe('categorias (ADR 0033)', () => {
  it('cria no fim da fila, renomeia, reordena e lista com a contagem de produtos; trilha sem nomes', async () => {
    const b = bed();
    const drinks = await b.createCategory.execute(context, sede, {
      congregationId: congId(1),
      name: 'Bebidas',
    });
    const snacks = await b.createCategory.execute(context, sede, {
      congregationId: congId(1),
      name: 'Lanches',
    });
    expect([drinks.position, snacks.position]).toEqual([0, 1]);
    const juice = await b.createProduct.execute(context, sede, {
      congregationId: congId(1),
      name: 'Suco',
      priceCents: 600,
    });
    await b.updateProduct.execute(context, sede, juice.id, {
      name: 'Suco',
      priceCents: 600,
      active: true,
      categoryId: drinks.id,
    });
    await b.updateCategory.execute(context, sede, snacks.id, {
      name: 'Salgados',
      position: 0,
    });
    await b.updateCategory.execute(context, sede, drinks.id, {
      name: 'Bebidas',
      position: 1,
    });
    expect(
      await b.listCategories.execute(context, sede, {
        congregationId: congId(1),
      }),
    ).toEqual([
      expect.objectContaining({ name: 'Salgados', productCount: 0 }),
      expect.objectContaining({ name: 'Bebidas', productCount: 1 }),
    ]);
    expect(b.audit.entries.map((e) => e.action)).toContain(
      'canteen.category_created',
    );
    expect(JSON.stringify(b.audit.entries)).not.toContain('Bebidas');
  });

  it('apagar categoria com produtos é recusado com a contagem; vazia, apaga', async () => {
    const b = bed();
    const drinks = await b.createCategory.execute(context, sede, {
      congregationId: congId(1),
      name: 'Bebidas',
    });
    for (const name of ['Suco', 'Água']) {
      const p = await b.createProduct.execute(context, sede, {
        congregationId: congId(1),
        name,
        priceCents: 300,
      });
      await b.updateProduct.execute(context, sede, p.id, {
        name,
        priceCents: 300,
        active: true,
        categoryId: drinks.id,
      });
    }
    const refused = await rejectionOf(() =>
      b.deleteCategory.execute(context, sede, drinks.id),
    );
    expect(refused).toBeInstanceOf(CategoryInUseError);
    expect(refused).toMatchObject({ count: 2 });
    expect(
      await b.listCategories.execute(context, sede, {
        congregationId: congId(1),
      }),
    ).toHaveLength(1);
    const empty = await b.createCategory.execute(context, sede, {
      congregationId: congId(1),
      name: 'Doces',
    });
    await b.deleteCategory.execute(context, sede, empty.id);
    expect(
      await b.listCategories.execute(context, sede, {
        congregationId: congId(1),
      }),
    ).toHaveLength(1);
  });

  it('produto não entra em categoria de outra congregação; quem só vê não cria categoria', async () => {
    const b = bed();
    const north = await b.createCategory.execute(context, access(null), {
      congregationId: congId(2),
      name: 'Bebidas',
    });
    const juice = await b.createProduct.execute(context, sede, {
      congregationId: congId(1),
      name: 'Suco',
      priceCents: 600,
    });
    expect(
      await rejectionOf(() =>
        b.updateProduct.execute(context, sede, juice.id, {
          name: 'Suco',
          priceCents: 600,
          active: true,
          categoryId: north.id,
        }),
      ),
    ).toBeInstanceOf(CategoryNotFoundError);
    expect(
      await rejectionOf(() =>
        b.createCategory.execute(context, readOnly, {
          congregationId: congId(1),
          name: 'Doces',
        }),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
  });
});

describe('foto do produto (ADR 0033)', () => {
  it('põe, troca (a anterior some do armazenamento), lê e tira', async () => {
    const b = bed();
    const juice = await b.createProduct.execute(context, sede, {
      congregationId: congId(1),
      name: 'Suco',
      priceCents: 600,
    });
    const first = await b.setPhoto.execute(context, sede, juice.id, PNG);
    expect(first.photoId).not.toBeNull();
    const second = await b.setPhoto.execute(context, sede, juice.id, PNG);
    expect(await b.files.get(orgId(1), first.photoId!)).toBeNull();
    expect(await b.getPhoto.execute(context, sede, juice.id)).toMatchObject({
      contentType: 'image/png',
    });
    const removed = await b.removePhoto.execute(context, sede, juice.id);
    expect(removed.photoId).toBeNull();
    expect(await b.files.get(orgId(1), second.photoId!)).toBeNull();
    expect(
      await rejectionOf(() => b.getPhoto.execute(context, sede, juice.id)),
    ).toBeInstanceOf(ProductNotFoundError);
    expect(b.audit.entries.map((e) => e.action)).toContain(
      'canteen.product_photo_changed',
    );
  });

  it('não é imagem: recusa sem guardar nada; quem só vê não troca; de outra congregação é "não existe"', async () => {
    const b = bed();
    const juice = await b.createProduct.execute(context, sede, {
      congregationId: congId(1),
      name: 'Suco',
      priceCents: 600,
    });
    expect(
      await rejectionOf(() =>
        b.setPhoto.execute(
          context,
          sede,
          juice.id,
          new TextEncoder().encode('%PDF'),
        ),
      ),
    ).toMatchObject({ field: 'photo' });
    expect(
      await rejectionOf(() =>
        b.setPhoto.execute(context, readOnly, juice.id, PNG),
      ),
    ).toBeInstanceOf(CanteenAccessDeniedError);
    expect(
      await rejectionOf(() =>
        b.getPhoto.execute(context, access([congId(2)]), juice.id),
      ),
    ).toBeInstanceOf(ProductNotFoundError);
  });
});
