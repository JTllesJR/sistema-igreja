import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../platform/database/prisma.service.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ConcurrencyConflictError } from '../../../shared/domain/concurrency-conflict.error.js';
import {
  ActorId,
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../shared/domain/text.js';
import {
  ClassNameInUseError,
  ClassNotFoundError,
  LessonNotFoundError,
  NotReversibleError,
  StudentAlreadyExistsError,
  StudentNotFoundError,
  TermNotFoundError,
} from '../domain/errors.js';
import {
  CashEntryId,
  ClassId,
  LessonId,
  MagazineMovementId,
  MemberRef,
  StudentId,
  TermId,
} from '../domain/ids.js';
import { CashEntry } from '../domain/cash.js';
import { Lesson } from '../domain/lesson.js';
import { MagazineMovement } from '../domain/magazine.js';
import { SchoolClass } from '../domain/school-class.js';
import { Student, type StudentIdentity } from '../domain/student.js';
import type {
  CashRepository,
  ClassRepository,
  CongregationScope,
  LessonRepository,
  MagazineRepository,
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

const withClasses = { classes: { include: { attendance: true } } } as const;
type LessonRow = Prisma.SundaySchoolLessonGetPayload<{
  include: typeof withClasses;
}>;

function toLesson(row: LessonRow): Lesson {
  return Lesson.restore({
    id: LessonId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    date: CalendarDate.fromStoredDate(row.date),
    records: new Map(
      row.classes.map((c) => [
        ClassId.of(c.classId),
        {
          presentStudentIds: c.attendance.map((a) => StudentId.of(a.studentId)),
          visitors: c.visitors,
          offeringCents: c.offeringCents,
        },
      ]),
    ),
    status: row.status,
    closedBy: row.closedBy === null ? null : ActorId.of(row.closedBy),
    closedAt: row.closedAt,
    reopenReason: row.reopenReason,
    version: row.version,
  });
}

/** Regrava os lançamentos das classes (poucos por domingo: mais simples, e tão correto, que calcular a diferença). */
async function writeRecords(tx: Prisma.TransactionClient, lesson: Lesson) {
  await tx.sundaySchoolLessonClass.deleteMany({
    where: { lessonId: lesson.id },
  });
  const classes = [...lesson.records.entries()];
  await tx.sundaySchoolLessonClass.createMany({
    data: classes.map(([classId, r]) => ({
      organizationId: lesson.organizationId,
      lessonId: lesson.id,
      classId,
      visitors: r.visitors,
      offeringCents: r.offeringCents,
    })),
  });
  await tx.sundaySchoolAttendance.createMany({
    data: classes.flatMap(([classId, r]) =>
      r.presentStudentIds.map((studentId) => ({
        organizationId: lesson.organizationId,
        lessonId: lesson.id,
        classId,
        studentId,
      })),
    ),
  });
}

const lessonColumns = (l: Lesson) => ({
  status: l.status,
  closedBy: l.closedBy,
  closedAt: l.closedAt,
  reopenReason: l.reopenReason,
});

export class PrismaLessonRepository implements LessonRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(lesson: Lesson): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.sundaySchoolLesson.create({
          data: {
            id: lesson.id,
            organizationId: lesson.organizationId,
            congregationId: lesson.congregationId,
            date: lesson.date.toDate(),
            ...lessonColumns(lesson),
            version: 0,
          },
        });
        await writeRecords(tx, lesson);
      });
    } catch (error) {
      // Outra pessoa abriu o mesmo domingo ao mesmo tempo: quem chama relê e tenta de novo.
      if (isUniqueViolation(error)) throw new ConcurrencyConflictError();
      throw error;
    }
  }

  async save(lesson: Lesson): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.sundaySchoolLesson.updateMany({
        where: {
          id: lesson.id,
          organizationId: lesson.organizationId,
          version: lesson.version,
        },
        data: { ...lessonColumns(lesson), version: { increment: 1 } },
      });
      if (count === 0) {
        await failedSave(
          tx.sundaySchoolLesson.findFirst({
            where: { id: lesson.id, organizationId: lesson.organizationId },
            select: { id: true },
          }),
          () => new LessonNotFoundError(),
        );
      }
      await writeRecords(tx, lesson);
    });
  }

  async findByDate(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: string,
  ) {
    const row = await this.prisma.sundaySchoolLesson.findFirst({
      where: {
        organizationId,
        congregationId,
        date: CalendarDate.parse(date, 'date').toDate(),
      },
      include: withClasses,
    });
    return row ? toLesson(row) : null;
  }

  async findPrevious(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: string,
  ) {
    const row = await this.prisma.sundaySchoolLesson.findFirst({
      where: {
        organizationId,
        congregationId,
        date: { lt: CalendarDate.parse(date, 'date').toDate() },
        classes: { some: {} },
      },
      orderBy: { date: 'desc' },
      include: withClasses,
    });
    return row ? toLesson(row) : null;
  }

  async listClosed(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ) {
    const rows = await this.prisma.sundaySchoolLesson.findMany({
      where: { organizationId, congregationId, status: 'CLOSED' },
      orderBy: { date: 'asc' },
      include: withClasses,
    });
    return rows.map(toLesson);
  }

  async listRecent(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    limit: number,
  ) {
    const rows = await this.prisma.sundaySchoolLesson.findMany({
      where: { organizationId, congregationId },
      orderBy: { date: 'desc' },
      take: limit,
      include: withClasses,
    });
    return rows.map(toLesson);
  }
}

function toCashEntry(row: Prisma.SundaySchoolCashEntryGetPayload<object>) {
  return CashEntry.restore({
    id: CashEntryId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    date: CalendarDate.fromStoredDate(row.date),
    direction: row.direction,
    amountCents: row.amountCents,
    description: row.description,
    reversesId: row.reversesId === null ? null : CashEntryId.of(row.reversesId),
    createdBy: ActorId.of(row.createdBy),
  });
}

/** O caixa no PostgreSQL: só INSERT (um gatilho recusa UPDATE e DELETE, ADR 0005). */
export class PrismaCashRepository implements CashRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(entry: CashEntry): Promise<void> {
    try {
      await this.prisma.sundaySchoolCashEntry.create({
        data: {
          id: entry.id,
          organizationId: entry.organizationId,
          congregationId: entry.congregationId,
          date: entry.date.toDate(),
          direction: entry.direction,
          amountCents: entry.amountCents,
          description: entry.description,
          reversesId: entry.reversesId,
          createdBy: entry.createdBy,
        },
      });
    } catch (error) {
      // O índice único de reverses_id: dois estornos do mesmo lançamento (inclusive ao mesmo tempo).
      if (isUniqueViolation(error)) throw new NotReversibleError();
      throw error;
    }
  }

  async findById(organizationId: OrganizationId, id: CashEntryId) {
    const row = await this.prisma.sundaySchoolCashEntry.findFirst({
      where: { id, organizationId },
    });
    return row ? toCashEntry(row) : null;
  }

  async list(organizationId: OrganizationId, congregationId: CongregationId) {
    const rows = await this.prisma.sundaySchoolCashEntry.findMany({
      where: { organizationId, congregationId },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toCashEntry);
  }
}

function toMovement(
  row: Prisma.SundaySchoolMagazineMovementGetPayload<object>,
): MagazineMovement {
  return MagazineMovement.restore({
    id: MagazineMovementId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    quarter: row.quarter,
    title: row.title,
    kind: row.kind,
    classId: row.classId === null ? null : ClassId.of(row.classId),
    quantity: row.quantity,
    date: CalendarDate.fromStoredDate(row.date),
  });
}

export class PrismaMagazineRepository implements MagazineRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(m: MagazineMovement): Promise<void> {
    await this.prisma.sundaySchoolMagazineMovement.create({
      data: {
        id: m.id,
        organizationId: m.organizationId,
        congregationId: m.congregationId,
        quarter: m.quarter,
        title: m.title,
        kind: m.kind,
        classId: m.classId,
        quantity: m.quantity,
        date: m.date.toDate(),
      },
    });
  }

  async remove(organizationId: OrganizationId, id: MagazineMovementId) {
    await this.prisma.sundaySchoolMagazineMovement.deleteMany({
      where: { id, organizationId },
    });
  }

  async findById(organizationId: OrganizationId, id: MagazineMovementId) {
    const row = await this.prisma.sundaySchoolMagazineMovement.findFirst({
      where: { id, organizationId },
    });
    return row ? toMovement(row) : null;
  }

  async list(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    quarter: string,
  ) {
    const rows = await this.prisma.sundaySchoolMagazineMovement.findMany({
      where: { organizationId, congregationId, quarter },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toMovement);
  }
}
