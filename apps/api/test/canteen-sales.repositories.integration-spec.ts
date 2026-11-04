import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  aProduct,
  aSale,
  aSession,
  memberId,
  orgId,
  congId,
} from '../src/modules/canteen/domain/testing/fixtures.js';
import { describeSalesRepositoriesContract } from '../src/modules/canteen/domain/testing/sales-repositories.contract.js';
import { PrismaProductRepository } from '../src/modules/canteen/infrastructure/prisma-canteen.repositories.js';
import {
  PrismaCashSessionRepository,
  PrismaCreditLimitRepository,
  PrismaCreditPaymentRepository,
  PrismaSaleRepository,
} from '../src/modules/canteen/infrastructure/prisma-sales.repositories.js';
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

/** Igrejas 1 e 2; congregações 1 a 3 e 10; membros 1 e 2 e produtos 1 e 2 (congregação 1), para as chaves estrangeiras. */
async function seeded() {
  await cleanDatabase(prisma);
  await seedOrganizations(prisma, [1, 2]);
  await seedCongregations(prisma, 1, [1, 2, 3]);
  await seedCongregations(prisma, 2, [10]);
  for (const n of [1, 2]) {
    await prisma.member.create({
      data: {
        id: memberId(n),
        organizationId: orgId(1),
        congregationId: congId(1),
        fullName: `Membro ${n}`,
        nameKey: `membro ${n}`,
      },
    });
  }
  const products = new PrismaProductRepository(prisma);
  await products.add(aProduct(1, 'Pastel', 700));
  await products.add(aProduct(2, 'Refri', 450));
  return {
    sessions: new PrismaCashSessionRepository(prisma),
    sales: new PrismaSaleRepository(prisma),
    payments: new PrismaCreditPaymentRepository(prisma),
    limits: new PrismaCreditLimitRepository(prisma),
  };
}

// A MESMA bateria que os repositórios em memória cumprem.
describeSalesRepositoriesContract('Prisma/PostgreSQL', seeded);

describe('Caixa e fiado: o que só o banco real prova', () => {
  it('a venda é imutável: nem apagar, nem mudar o valor, nem "descancelar"', async () => {
    const repos = await seeded();
    const session = aSession(1);
    await repos.sessions.add(session);
    const sale = aSale(1, session);
    await repos.sales.add(sale);

    await expect(
      prisma.canteenSale.deleteMany({ where: { id: sale.id } }),
    ).rejects.toThrow(/imutável/);
    await expect(
      prisma.canteenSale.updateMany({
        where: { id: sale.id },
        data: { method: 'PIX' },
      }),
    ).rejects.toThrow(/imutável/);
    await expect(
      prisma.canteenSaleItem.updateMany({
        where: { saleId: sale.id },
        data: { unitPriceCents: 1 },
      }),
    ).rejects.toThrow(/imutável/);

    // Cancelar, uma vez, passa; mexer de novo (mesmo para tirar o cancelamento) é recusado.
    await prisma.canteenSale.updateMany({
      where: { id: sale.id },
      data: {
        cancelledAt: new Date(),
        cancelledBy: memberId(1),
        cancelReason: 'teste',
      },
    });
    await expect(
      prisma.canteenSale.updateMany({
        where: { id: sale.id },
        data: { cancelledAt: null, cancelledBy: null, cancelReason: null },
      }),
    ).rejects.toThrow(/imutável/);
  });

  it('venda de um caixa de outra congregação é recusada (chave composta com a congregação)', async () => {
    const repos = await seeded();
    await repos.sessions.add(aSession(1));
    await expect(
      prisma.canteenSale.create({
        data: {
          id: memberId(99),
          organizationId: orgId(1),
          congregationId: congId(2),
          sessionId: aSession(1).id,
          date: new Date('2026-11-01'),
          method: 'CASH',
          soldBy: memberId(1),
          soldAt: new Date(),
        },
      }),
    ).rejects.toThrow();
  });

  it('o CHECK recusa fiado sem membro e à vista com membro, mesmo contornando o domínio', async () => {
    const repos = await seeded();
    await repos.sessions.add(aSession(1));
    const sale = (method: 'CREDIT' | 'CASH', member: string | null) =>
      prisma.canteenSale.create({
        data: {
          id: method === 'CREDIT' ? memberId(98) : memberId(97),
          organizationId: orgId(1),
          congregationId: congId(1),
          sessionId: aSession(1).id,
          date: new Date('2026-11-01'),
          method,
          memberId: member,
          soldBy: memberId(1),
          soldAt: new Date(),
        },
      });
    await expect(sale('CREDIT', null)).rejects.toThrow(/member_only_on_credit/);
    await expect(sale('CASH', memberId(1))).rejects.toThrow(
      /member_only_on_credit/,
    );
  });
});
