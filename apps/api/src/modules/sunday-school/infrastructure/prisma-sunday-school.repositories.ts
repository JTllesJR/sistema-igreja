import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../platform/database/prisma.service.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ConcurrencyConflictError } from '../../../shared/domain/concurrency-conflict.error.js';
import {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../shared/domain/text.js';
import {
  ClassNameInUseError,
  ClassNotFoundError,
  StudentAlreadyExistsError,
  StudentNotFoundError,
  TermNotFoundError,
} from '../domain/errors.js';
import { ClassId, MemberRef, StudentId, TermId } from '../domain/ids.js';
import { SchoolClass } from '../domain/school-class.js';
import { Student, type StudentIdentity } from '../domain/student.js';
import type {
  ClassRepository,
  CongregationScope,
  StudentRepository,
  TermRepository,
} from '../domain/sunday-school.repositories.js';
import { Term } from '../domain/term.js';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

/** Lista vazia = `IN ()` = nenhuma linha; `null` = a igreja toda. */
const inScope = (scope: CongregationScope) =>
  scope === null ? {} : { congregationId: { in: [...scope] } };

const toDay = (date: Date | null) =>
  date === null ? null : CalendarDate.fromStoredDate(date);

/** `UPDATE ... WHERE version = ?` não pegou nada: inexistente ou versão velha. */
async function failedSave(
  exists: Promise<unknown>,
  notFound: () => Error,
): Promise<never> {
  throw (await exists) ? new ConcurrencyConflictError() : notFound();
}

export class PrismaClassRepository implements ClassRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(c: SchoolClass): Promise<void> {
    try {
      await this.prisma.sundaySchoolClass.create({
        data: {
          id: c.id,
          organizationId: c.organizationId,
          congregationId: c.congregationId,
          name: c.name,
          nameKey: comparisonKey(c.name),
          active: c.active,
          version: 0,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ClassNameInUseError();
      throw error;
    }
  }

  async save(c: SchoolClass): Promise<void> {
    let count: number;
    try {
      ({ count } = await this.prisma.sundaySchoolClass.updateMany({
        where: {
          id: c.id,
          organizationId: c.organizationId,
          version: c.version,
        },
        data: {
          name: c.name,
          nameKey: comparisonKey(c.name),
          active: c.active,
          version: { increment: 1 },
        },
      }));
    } catch (error) {
      if (isUniqueViolation(error)) throw new ClassNameInUseError();
      throw error;
    }
    if (count === 0) {
      await failedSave(
        this.prisma.sundaySchoolClass.findFirst({
          where: { id: c.id, organizationId: c.organizationId },
          select: { id: true },
        }),
        () => new ClassNotFoundError(),
      );
    }
  }

  async findById(organizationId: OrganizationId, id: ClassId) {
    const row = await this.prisma.sundaySchoolClass.findFirst({
      where: { id, organizationId },
    });
    return row ? toClass(row) : null;
  }

  async list(organizationId: OrganizationId, scope: CongregationScope) {
    const rows = await this.prisma.sundaySchoolClass.findMany({
      where: { organizationId, ...inScope(scope) },
    });
    // Ordem em português (a do banco depende da collation instalada).
    return rows
      .map(toClass)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }
}

function toClass(row: Prisma.SundaySchoolClassGetPayload<object>): SchoolClass {
  return SchoolClass.restore({
    id: ClassId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    name: row.name,
    active: row.active,
    version: row.version,
  });
}

const withEnrollments = { enrollments: true } as const;
type StudentRow = Prisma.SundaySchoolStudentGetPayload<{
  include: typeof withEnrollments;
}>;

function identityColumns(identity: StudentIdentity) {
  return identity.kind === 'MEMBER'
    ? { memberId: identity.memberId, guestName: null, guestPhone: null }
    : { memberId: null, guestName: identity.name, guestPhone: identity.phone };
}

function enrollmentRows(s: Student) {
  return s.enrollments.map((e) => ({
    organizationId: s.organizationId,
    studentId: s.id,
    classId: e.classId,
    startsOn: e.from.toDate(),
    endsOn: e.until?.toDate() ?? null,
  }));
}

function toStudent(row: StudentRow): Student {
  return Student.restore({
    id: StudentId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    identity:
      row.memberId !== null
        ? { kind: 'MEMBER', memberId: MemberRef.of(row.memberId) }
        : { kind: 'GUEST', name: row.guestName!, phone: row.guestPhone },
    enrollments: row.enrollments.map((e) => ({
      classId: ClassId.of(e.classId),
      from: CalendarDate.fromStoredDate(e.startsOn),
      until: toDay(e.endsOn),
    })),
    version: row.version,
  });
}

export class PrismaStudentRepository implements StudentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(s: Student): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.sundaySchoolStudent.create({
          data: {
            id: s.id,
            organizationId: s.organizationId,
            congregationId: s.congregationId,
            ...identityColumns(s.identity),
            version: 0,
          },
        });
        await tx.sundaySchoolEnrollment.createMany({ data: enrollmentRows(s) });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new StudentAlreadyExistsError();
      throw error;
    }
  }

  async save(s: Student): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.sundaySchoolStudent.updateMany({
        where: {
          id: s.id,
          organizationId: s.organizationId,
          version: s.version,
        },
        data: { ...identityColumns(s.identity), version: { increment: 1 } },
      });
      if (count === 0) {
        await failedSave(
          tx.sundaySchoolStudent.findFirst({
            where: { id: s.id, organizationId: s.organizationId },
            select: { id: true },
          }),
          () => new StudentNotFoundError(),
        );
      }
      // Poucas matrículas por aluno: regravar todas é mais simples (e tão correto) que calcular a diferença.
      await tx.sundaySchoolEnrollment.deleteMany({
        where: { studentId: s.id },
      });
      await tx.sundaySchoolEnrollment.createMany({ data: enrollmentRows(s) });
    });
  }

  async findById(organizationId: OrganizationId, id: StudentId) {
    const row = await this.prisma.sundaySchoolStudent.findFirst({
      where: { id, organizationId },
      include: withEnrollments,
    });
    return row ? toStudent(row) : null;
  }

  async list(organizationId: OrganizationId, scope: CongregationScope) {
    const rows = await this.prisma.sundaySchoolStudent.findMany({
      where: { organizationId, ...inScope(scope) },
      include: withEnrollments,
    });
    return rows.map(toStudent);
  }
}

function toTerm(row: Prisma.SundaySchoolTermGetPayload<object>): Term {
  return Term.restore({
    id: TermId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    role: row.role,
    memberId: MemberRef.of(row.memberId),
    classId: row.classId === null ? null : ClassId.of(row.classId),
    from: CalendarDate.fromStoredDate(row.startsOn),
    until: toDay(row.endsOn),
    version: row.version,
  });
}

export class PrismaTermRepository implements TermRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(t: Term): Promise<void> {
    await this.prisma.sundaySchoolTerm.create({
      data: {
        id: t.id,
        organizationId: t.organizationId,
        congregationId: t.congregationId,
        role: t.role,
        memberId: t.memberId,
        classId: t.classId,
        startsOn: t.from.toDate(),
        endsOn: t.until?.toDate() ?? null,
        version: 0,
      },
    });
  }

  async save(t: Term): Promise<void> {
    const { count } = await this.prisma.sundaySchoolTerm.updateMany({
      where: { id: t.id, organizationId: t.organizationId, version: t.version },
      data: { endsOn: t.until?.toDate() ?? null, version: { increment: 1 } },
    });
    if (count === 0) {
      await failedSave(
        this.prisma.sundaySchoolTerm.findFirst({
          where: { id: t.id, organizationId: t.organizationId },
          select: { id: true },
        }),
        () => new TermNotFoundError(),
      );
    }
  }

  async findById(organizationId: OrganizationId, id: TermId) {
    const row = await this.prisma.sundaySchoolTerm.findFirst({
      where: { id, organizationId },
    });
    return row ? toTerm(row) : null;
  }

  async list(organizationId: OrganizationId, scope: CongregationScope) {
    const rows = await this.prisma.sundaySchoolTerm.findMany({
      where: { organizationId, ...inScope(scope) },
      orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toTerm);
  }
}
