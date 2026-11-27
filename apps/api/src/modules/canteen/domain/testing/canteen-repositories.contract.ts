import { beforeEach, describe, expect, it } from 'vitest';
import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import { Category } from '../catalog.js';
import { Customer } from '../customers.js';
import type {
  CategoryRepository,
  CustomerRepository,
  ProductRepository,
  StockMovementRepository,
  SupplyRepository,
} from '../canteen.repositories.js';
import {
  CategoryNotFoundError,
  CustomerNotFoundError,
  NameInUseError,
  ProductNotFoundError,
  SupplyNotFoundError,
} from '../errors.js';
import {
  aMovement,
  aProduct,
  aSupply,
  categoryId,
  congId,
  customerId,
  movementId,
  orgId,
  productId,
  supplyId,
} from './fixtures.js';

export interface CanteenRepositories {
  products: ProductRepository;
  categories: CategoryRepository;
  customers: CustomerRepository;
  /**
   * Só para a foto do produto existir de verdade (no banco, a coluna aponta para `stored_file`). Descrito aqui, e não com
   * a porta `FileStorage`, porque o domínio não importa a camada de aplicação (ADR 0001).
   */
  files: {
    put(file: {
      organizationId: ReturnType<typeof orgId>;
      id: string;
      contentType: string;
      bytes: Uint8Array;
    }): Promise<void>;
  };
  supplies: SupplyRepository;
  movements: StockMovementRepository;
}

/**
 * Contrato dos repositórios da Cantina (ADR 0027), para o fake e o PostgreSQL. Requisitos do ambiente: igrejas `orgId(1)` e
 * `orgId(2)`; congregações `congId(1)` a `congId(3)` da igreja 1 e `congId(10)` da 2. `make` devolve repositórios VAZIOS.
 */
export function describeCanteenRepositoriesContract(
  label: string,
  make: () => CanteenRepositories | Promise<CanteenRepositories>,
): void {
  describe(`Repositórios da Cantina (${label})`, () => {
    let repos: CanteenRepositories;

    beforeEach(async () => {
      repos = await make();
    });

    it('produto: add + findById, lista em ordem de nome, só da igreja e do escopo', async () => {
      await repos.products.add(aProduct(1, 'Refrigerante', 600));
      await repos.products.add(aProduct(2, 'Coxinha', 500));
      await repos.products.add(aProduct(3, 'Bolo', 400, { congregation: 2 }));
      await repos.products.add(
        aProduct(4, 'Outro', 100, { organization: 2, congregation: 10 }),
      );

      expect(
        await repos.products.findById(orgId(1), productId(1)),
      ).toMatchObject({ name: 'Refrigerante', priceCents: 600, version: 0 });
      expect(await repos.products.findById(orgId(2), productId(1))).toBeNull();
      expect(
        (await repos.products.list(orgId(1), null)).map((p) => p.name),
      ).toEqual(['Bolo', 'Coxinha', 'Refrigerante']);
      expect(
        (await repos.products.list(orgId(1), [congId(1)])).map((p) => p.name),
      ).toEqual(['Coxinha', 'Refrigerante']);
      expect(await repos.products.list(orgId(1), [])).toEqual([]);
    });

    const category = (
      n: number,
      name: string,
      position: number,
      congregation = 1,
    ) =>
      Category.create({
        id: categoryId(n),
        organizationId: orgId(),
        congregationId: congId(congregation),
        name,
        position,
      });

    it('categoria: lista por posição (empate, por nome), só da igreja e do escopo; nome repetido é recusado', async () => {
      // Posições contra o alfabeto: a ordem por posição não pode coincidir com a por nome.
      await repos.categories.add(category(1, 'Lanches', 0));
      await repos.categories.add(category(2, 'Doces', 1));
      await repos.categories.add(category(3, 'Bebidas', 1));
      await repos.categories.add(category(4, 'Almoço', 0, 2));
      expect(
        (await repos.categories.list(orgId(1), [congId(1)])).map((c) => c.name),
      ).toEqual(['Lanches', 'Bebidas', 'Doces']);
      expect(
        await repos.categories.findById(orgId(2), categoryId(1)),
      ).toBeNull();
      await expect(
        repos.categories.add(category(5, 'LANCHES', 2)),
      ).rejects.toBeInstanceOf(NameInUseError);
    });

    it('categoria: renomear e mover com versão; apagar some da lista; inexistente é NotFound', async () => {
      await repos.categories.add(category(1, 'Lanches', 0));
      const saved = (await repos.categories.findById(orgId(1), categoryId(1)))!;
      saved.rename('Salgados');
      saved.moveTo(4);
      await repos.categories.save(saved);
      expect(
        await repos.categories.findById(orgId(1), categoryId(1)),
      ).toMatchObject({ name: 'Salgados', position: 4, version: 1 });
      await expect(repos.categories.save(saved)).rejects.toBeInstanceOf(
        ConcurrencyConflictError,
      );
      await repos.categories.remove(orgId(1), categoryId(1));
      expect(await repos.categories.list(orgId(1), null)).toEqual([]);
      await expect(
        repos.categories.save(category(9, 'Nova', 0)),
      ).rejects.toBeInstanceOf(CategoryNotFoundError);
    });

    it('produto guarda a categoria e a foto; countByCategory conta só os da categoria', async () => {
      await repos.categories.add(category(1, 'Bebidas', 0));
      await repos.products.add(aProduct(1, 'Suco', 600));
      await repos.products.add(aProduct(2, 'Água', 300));
      await repos.files.put({
        organizationId: orgId(),
        id: '00000000-0000-4000-8000-00000000f001',
        contentType: 'image/png',
        bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      });
      const juice = (await repos.products.findById(orgId(1), productId(1)))!;
      juice.update({
        name: 'Suco',
        priceCents: 600,
        active: true,
        categoryId: categoryId(1),
      });
      juice.setPhoto('00000000-0000-4000-8000-00000000f001');
      await repos.products.save(juice);
      expect(
        await repos.products.findById(orgId(1), productId(1)),
      ).toMatchObject({
        categoryId: categoryId(1),
        photoId: '00000000-0000-4000-8000-00000000f001',
      });
      expect(
        await repos.products.countByCategory(orgId(1), categoryId(1)),
      ).toBe(1);
      expect(
        await repos.products.countByCategory(orgId(2), categoryId(1)),
      ).toBe(0);
    });

    const customer = (
      n: number,
      name: string,
      where: { congregation?: number; organization?: number } = {},
    ) =>
      Customer.create({
        id: customerId(n),
        organizationId: orgId(where.organization ?? 1),
        congregationId: congId(where.congregation ?? 1),
        name,
        phone: n % 2 === 0 ? '27999990000' : null,
      });

    it('cliente: homônimos convivem; busca sem acento, só da congregação e da igreja, em ordem de nome', async () => {
      await repos.customers.add(customer(1, 'Ana Souza'));
      await repos.customers.add(customer(2, 'Ana Souza'));
      await repos.customers.add(customer(3, 'João Pedro'));
      await repos.customers.add(customer(4, 'Joana Lima', { congregation: 2 }));
      await repos.customers.add(
        customer(5, 'João Outro', { organization: 2, congregation: 10 }),
      );
      expect(
        (await repos.customers.search(orgId(1), congId(1), 'joao', 10)).map(
          (c) => c.name,
        ),
      ).toEqual(['João Pedro']);
      expect(
        (await repos.customers.search(orgId(1), congId(1), null, 10)).map(
          (c) => c.name,
        ),
      ).toEqual(['Ana Souza', 'Ana Souza', 'João Pedro']);
      expect(
        await repos.customers.search(orgId(1), congId(1), null, 2),
      ).toHaveLength(2);
      expect(
        await repos.customers.findById(orgId(2), customerId(1)),
      ).toBeNull();
      expect(
        await repos.customers.findById(orgId(1), customerId(2)),
      ).toMatchObject({ phone: '27999990000', version: 0 });
    });

    it('cliente: save com versão; remove; inexistente é NotFound', async () => {
      await repos.customers.add(customer(1, 'Lia'));
      const lia = (await repos.customers.findById(orgId(1), customerId(1)))!;
      lia.update({ name: 'Lia Souza', phone: '2733334444' });
      await repos.customers.save(lia);
      expect(
        await repos.customers.findById(orgId(1), customerId(1)),
      ).toMatchObject({ name: 'Lia Souza', phone: '2733334444', version: 1 });
      await expect(repos.customers.save(lia)).rejects.toBeInstanceOf(
        ConcurrencyConflictError,
      );
      await expect(
        repos.customers.save(customer(9, 'Ninguém')),
      ).rejects.toBeInstanceOf(CustomerNotFoundError);
      await repos.customers.remove(orgId(1), customerId(1));
      expect(
        await repos.customers.findById(orgId(1), customerId(1)),
      ).toBeNull();
    });

    it('nome repetido na congregação (sem caixa nem acento) é recusado; noutra congregação, não', async () => {
      await repos.products.add(aProduct(1, 'Pão de queijo'));
      await expect(
        repos.products.add(aProduct(2, 'PAO DE QUEIJO')),
      ).rejects.toBeInstanceOf(NameInUseError);
      await repos.products.add(
        aProduct(3, 'Pão de queijo', 500, { congregation: 2 }),
      );
      await repos.supplies.add(aSupply(1, { name: 'Leite' }));
      await expect(
        repos.supplies.add(aSupply(2, { name: 'leite' })),
      ).rejects.toBeInstanceOf(NameInUseError);
    });

    it('save grava e incrementa a versão; versão velha é conflito; inexistente é NotFound', async () => {
      await repos.products.add(aProduct(1, 'Pastel', 700));
      const first = (await repos.products.findById(orgId(1), productId(1)))!;
      const stale = (await repos.products.findById(orgId(1), productId(1)))!;
      first.update({ name: 'Pastel', priceCents: 800, active: false });
      await repos.products.save(first);
      expect(
        await repos.products.findById(orgId(1), productId(1)),
      ).toMatchObject({ priceCents: 800, active: false, version: 1 });
      stale.update({ name: 'Pastel', priceCents: 900, active: true });
      await expect(repos.products.save(stale)).rejects.toBeInstanceOf(
        ConcurrencyConflictError,
      );
      await expect(
        repos.products.save(aProduct(9, 'Novo')),
      ).rejects.toBeInstanceOf(ProductNotFoundError);

      await repos.supplies.add(aSupply(1, { unit: 'kg', minimumMilli: 2500 }));
      const supply = (await repos.supplies.findById(orgId(1), supplyId(1)))!;
      expect(supply).toMatchObject({ unit: 'kg', minimumMilli: 2500 });
      supply.update({
        name: 'Farinha',
        unit: 'kg',
        costCents: 650,
        minimumMilli: 1000,
        active: true,
      });
      await repos.supplies.save(supply);
      expect(
        await repos.supplies.findById(orgId(1), supplyId(1)),
      ).toMatchObject({ name: 'Farinha', costCents: 650, version: 1 });
      await expect(repos.supplies.save(aSupply(9))).rejects.toBeInstanceOf(
        SupplyNotFoundError,
      );
    });

    it('movimentos: voltam iguais, por congregação; remover tira só o pedido e só na igreja', async () => {
      await repos.supplies.add(aSupply(1));
      await repos.supplies.add(aSupply(3, {}, { congregation: 2 }));
      const loss = aMovement(2, {
        reason: 'LOSS',
        quantityMilli: 1500,
        note: 'venceu',
      });
      await repos.movements.add(aMovement(1));
      await repos.movements.add(loss);
      await repos.movements.add(
        aMovement(3, { supply: 3 }, { congregation: 2 }),
      );

      expect(await repos.movements.findById(orgId(1), movementId(2))).toEqual(
        loss,
      );
      expect(
        (await repos.movements.list(orgId(1), congId(1)))
          .map((m) => m.id)
          .sort(),
      ).toEqual([movementId(1), movementId(2)].sort());

      await repos.movements.remove(orgId(2), movementId(1));
      expect(
        await repos.movements.findById(orgId(1), movementId(1)),
      ).not.toBeNull();
      await repos.movements.remove(orgId(1), movementId(1));
      expect(
        await repos.movements.findById(orgId(1), movementId(1)),
      ).toBeNull();
    });
  });
}
