import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { describeCanteenRepositoriesContract } from '../src/modules/canteen/domain/testing/canteen-repositories.contract.js';
import {
  aMovement,
  aSupply,
} from '../src/modules/canteen/domain/testing/fixtures.js';
import { PrismaFileStorage } from '../src/modules/files/infrastructure/prisma-file-storage.js';
import {
  PrismaCategoryRepository,
  PrismaCustomerRepository,
  PrismaProductRepository,
  PrismaStockMovementRepository,
  PrismaSupplyRepository,
} from '../src/modules/canteen/infrastructure/prisma-canteen.repositories.js';
import { ConfigModule } from '../src/platform/config/config.module.js';
import { DatabaseModule } from '../src/platform/database/database.module.js';
import { PrismaService } from '../src/platform/database/prisma.service.js';
import { cleanDatabase } from './support/clean-database.js';
import { seedCongregations, seedOrganizations } from './support/seed.js';

let moduleRef: TestingModule;
let prisma: PrismaService;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
    imports: [ConfigModule, DatabaseModule],
  }).compile();
  prisma = moduleRef.get(PrismaService);
});

afterAll(async () => {
  await cleanDatabase(prisma);
  await moduleRef.close();
});

/** Igrejas 1 e 2; congregações 1 a 3 (igreja 1) e 10 (igreja 2). */
async function seeded() {
  await cleanDatabase(prisma);
  await seedOrganizations(prisma, [1, 2]);
  await seedCongregations(prisma, 1, [1, 2, 3]);
  await seedCongregations(prisma, 2, [10]);
  return {
    products: new PrismaProductRepository(prisma),
    categories: new PrismaCategoryRepository(prisma),
    customers: new PrismaCustomerRepository(prisma),
    files: new PrismaFileStorage(prisma),
    supplies: new PrismaSupplyRepository(prisma),
    movements: new PrismaStockMovementRepository(prisma),
  };
}

// A MESMA bateria que os repositórios em memória cumprem.
describeCanteenRepositoriesContract('Prisma/PostgreSQL', seeded);

describe('Cantina: o que só o banco real prova', () => {
  it('movimento de um insumo de outra igreja é recusado (chave estrangeira composta)', async () => {
    const repos = await seeded();
    // O insumo 1 é da igreja 1; o movimento, da igreja 2.
    await repos.supplies.add(aSupply(1));
    await expect(
      repos.movements.add(
        aMovement(1, {}, { organization: 2, congregation: 10 }),
      ),
    ).rejects.toThrow();
  });

  it('o CHECK recusa perda sem motivo, mesmo contornando o domínio', async () => {
    const repos = await seeded();
    await repos.supplies.add(aSupply(1));
    await repos.movements.add(aMovement(1));
    await expect(
      prisma.canteenStockMovement.updateMany({
        data: { reason: 'LOSS', note: null },
      }),
    ).rejects.toThrow();
  });
});
