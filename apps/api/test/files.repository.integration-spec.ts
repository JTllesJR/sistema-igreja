import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll } from 'vitest';
import { PrismaFileStorage } from '../src/modules/files/infrastructure/prisma-file-storage.js';
import { describeFileStorageContract } from '../src/modules/files/testing/file-storage.contract.js';
import { ConfigModule } from '../src/platform/config/config.module.js';
import { DatabaseModule } from '../src/platform/database/database.module.js';
import { PrismaService } from '../src/platform/database/prisma.service.js';
import { cleanDatabase } from './support/clean-database.js';
import { seedOrganizations } from './support/seed.js';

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

// A MESMA bateria do fake em memória (ADR 0029).
describeFileStorageContract('Prisma/PostgreSQL', async () => {
  await cleanDatabase(prisma);
  await seedOrganizations(prisma, [1, 2]);
  return new PrismaFileStorage(prisma);
});
