import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  aCashEntry,
  aClass,
  aGuest,
  aMember,
  aTerm,
  classId,
  congId,
  memberRef,
  orgId,
} from '../src/modules/sunday-school/domain/testing/fixtures.js';
import { describeCashMagazineRepositoriesContract } from '../src/modules/sunday-school/domain/testing/cash-magazine-repositories.contract.js';
import { describeSundaySchoolRepositoriesContract } from '../src/modules/sunday-school/domain/testing/sunday-school-repositories.contract.js';
import {
  PrismaCashRepository,
  PrismaClassRepository,
  PrismaLessonRepository,
  PrismaMagazineRepository,
  PrismaStudentRepository,
  PrismaTermRepository,
} from '../src/modules/sunday-school/infrastructure/prisma-sunday-school.repositories.js';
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

/** Igrejas 1 e 2; congregações 1 a 3 (igreja 1) e 10 (igreja 2); membros 1 a 3 na congregação 1 da igreja 1. */
async function seeded() {
  await cleanDatabase(prisma);
  await seedOrganizations(prisma, [1, 2]);
  await seedCongregations(prisma, 1, [1, 2, 3]);
  await seedCongregations(prisma, 2, [10]);
  for (const n of [1, 2, 3]) {
    await prisma.member.create({
      data: {
        id: memberRef(n),
        organizationId: orgId(1),
        congregationId: congId(1),
        fullName: `Membro ${n}`,
        nameKey: `membro ${n}`,
      },
    });
  }
  return {
    classes: new PrismaClassRepository(prisma),
    students: new PrismaStudentRepository(prisma),
    terms: new PrismaTermRepository(prisma),
    lessons: new PrismaLessonRepository(prisma),
  };
}

// A MESMA bateria que os repositórios em memória cumprem.
describeSundaySchoolRepositoriesContract('Prisma/PostgreSQL', seeded);
describeCashMagazineRepositoriesContract('Prisma/PostgreSQL', async () => ({
  ...(await seeded()),
  cash: new PrismaCashRepository(prisma),
  magazines: new PrismaMagazineRepository(prisma),
}));

describe('Repositórios da EBD: o que só o banco real prova', () => {
  it('membro de outra igreja não vira aluno (chave estrangeira composta)', async () => {
    const repos = await seeded();
    // A classe é da igreja 2: só a chave do membro (que é da igreja 1) pode barrar.
    await repos.classes.add(
      aClass(5, 'Adultos', { organization: 2, congregation: 10 }),
    );
    const outsider = aMember(
      1,
      { classId: classId(5) },
      { organization: 2, congregation: 10 },
    );
    await expect(repos.students.add(outsider)).rejects.toThrow(
      /foreign key|member/i,
    );
  });

  it('o CHECK recusa aluno que é membro e não membro ao mesmo tempo', async () => {
    const repos = await seeded();
    await repos.classes.add(aClass(1));
    await repos.students.add(aGuest(1));
    await expect(
      prisma.sundaySchoolStudent.updateMany({
        data: { memberId: memberRef(1) },
      }),
    ).rejects.toThrow();
  });

  it('o caixa é imutável no banco: UPDATE e DELETE são recusados pelo gatilho', async () => {
    await seeded();
    await new PrismaCashRepository(prisma).add(aCashEntry(1));
    await expect(
      prisma.sundaySchoolCashEntry.updateMany({ data: { amountCents: 1 } }),
    ).rejects.toThrow(/imutável/);
    await expect(prisma.sundaySchoolCashEntry.deleteMany()).rejects.toThrow(
      /imutável/,
    );
  });

  it('o CHECK recusa professor sem classe e cargo com classe', async () => {
    const repos = await seeded();
    await repos.classes.add(aClass(1));
    await repos.terms.add(aTerm(1));
    await expect(
      prisma.sundaySchoolTerm.updateMany({ data: { classId: classId(1) } }),
    ).rejects.toThrow();
  });
});
