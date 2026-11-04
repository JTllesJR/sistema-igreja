import { beforeEach, describe, expect, it } from 'vitest';
import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type {
  ProductRepository,
  StockMovementRepository,
  SupplyRepository,
} from '../canteen.repositories.js';
import {
  NameInUseError,
  ProductNotFoundError,
  SupplyNotFoundError,
} from '../errors.js';
import {
  aMovement,
  aProduct,
  aSupply,
  congId,
  movementId,
  orgId,
  productId,
  supplyId,
} from './fixtures.js';

export interface CanteenRepositories {
  products: ProductRepository;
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
