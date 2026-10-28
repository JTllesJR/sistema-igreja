import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anEvent } from '../src/modules/calendar/domain/testing/fixtures.js';
import { describeCalendarEventRepositoryContract } from '../src/modules/calendar/domain/testing/calendar-event-repository.contract.js';
import { PrismaCalendarEventRepository } from '../src/modules/calendar/infrastructure/prisma-calendar-event.repository.js';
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

/** Igrejas 1 e 2; congregações 1 a 3 (igreja 1) e 10 (igreja 2), como pedem as fixtures. */
async function seeded(): Promise<PrismaCalendarEventRepository> {
  await cleanDatabase(prisma);
  await seedOrganizations(prisma, [1, 2]);
  await seedCongregations(prisma, 1, [1, 2, 3]);
  await seedCongregations(prisma, 2, [10]);
  return new PrismaCalendarEventRepository(prisma);
}

// A MESMA bateria que o fake em memória cumpre.
describeCalendarEventRepositoryContract('Prisma/PostgreSQL', seeded);

describe('PrismaCalendarEventRepository: o que só o banco real prova', () => {
  it('a congregação tem de ser da mesma igreja (chave estrangeira composta)', async () => {
    const repository = await seeded();
    // Congregação 10 é da igreja 2; o evento é da igreja 1.
    await expect(
      repository.add(anEvent(1, {}, { organization: 1, congregation: 10 })),
    ).rejects.toThrow();
  });

  it('a hora "de parede" volta igual, sem fuso', async () => {
    const repository = await seeded();
    await repository.add(anEvent(1));
    const [row] = await prisma.$queryRaw<{ starts_at: string }[]>`
      SELECT to_char(starts_at, 'YYYY-MM-DD"T"HH24:MI') AS starts_at FROM calendar_event`;
    expect(row?.starts_at).toBe('2026-10-04T19:00');
  });
});
