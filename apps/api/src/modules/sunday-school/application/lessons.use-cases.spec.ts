import { describe, expect, it } from 'vitest';
import type { RequestContext } from '../../../shared/application/request-context.js';
import {
  ActorId,
  type CongregationId,
} from '../../../shared/domain/identifiers.js';
import { FixedClock } from '../../../shared/testing/fixed-clock.js';
import { InMemoryAuditLog } from '../../../shared/testing/in-memory-audit-log.js';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import { SequentialIdGenerator } from '../../../shared/testing/sequential-id-generator.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import {
  LessonClosedError,
  LessonNotFoundError,
  SundaySchoolAccessDeniedError,
} from '../domain/errors.js';
import {
  aClass,
  aGuest,
  aMember,
  aTerm,
  classId,
  congId,
  memberRef,
  orgId,
  studentId,
} from '../domain/testing/fixtures.js';
import {
  InMemoryClassRepository,
  InMemoryLessonRepository,
  InMemoryStudentRepository,
  InMemoryTermRepository,
} from '../domain/testing/in-memory-sunday-school.repositories.js';
import {
  CloseLessonUseCase,
  GetLessonUseCase,
  GetReportUseCase,
  ListLessonsUseCase,
  RecordClassUseCase,
  ReopenLessonUseCase,
} from './lessons.use-cases.js';
import type { MemberInfo, SundaySchoolAccess } from './ports.js';

const context: RequestContext = {
  organizationId: orgId(1),
  actorId: ActorId.of(uuidFor(900)),
};

const access = (
  read: CongregationId[] | null,
  write: CongregationId[] | null = read,
  close: CongregationId[] | null = write,
): SundaySchoolAccess => ({
  readableCongregations: () => read,
  canRead: (c) => read === null || read.includes(c),
  canWrite: (c) => write === null || write.includes(c),
  canClose: (c) => close === null || close.includes(c),
  canReadCash: (c) => read === null || read.includes(c),
});
const everything = access(null);
/** Lança, mas não fecha (um professor, por exemplo). */
const writerOnly = access(null, null, []);
const readOnly = access(null, [], []);

const MEMBERS: MemberInfo[] = [
  { id: memberRef(1), fullName: 'Ana Souza', congregationId: congId(1) },
  { id: memberRef(2), fullName: 'Bruno Lima', congregationId: congId(1) },
  { id: memberRef(3), fullName: 'Carla Dias', congregationId: congId(1) },
];

/** Classe 1 (Adultos): Ana e Bruno (membros) e um visitante cadastrado; classe 2 (Jovens): Carla. Todos desde 01/02. */
async function bed() {
  const classes = new InMemoryClassRepository();
  const students = new InMemoryStudentRepository();
  const terms = new InMemoryTermRepository();
  const lessons = new InMemoryLessonRepository();
  const audit = new InMemoryAuditLog();
  const members = {
    findMany: (_: unknown, ids: readonly string[]) =>
      Promise.resolve(MEMBERS.filter((m) => ids.includes(m.id))),
    search: () => Promise.resolve([]),
  };
  await classes.add(aClass(1, 'Adultos'));
  await classes.add(aClass(2, 'Jovens'));
  await students.add(aMember(1));
  await students.add(aMember(2));
  await students.add(aGuest(3, { name: 'Visitante Teste' }));
  await students.add(aMember(4, { member: 3, classId: classId(2) }));
  const ids = new SequentialIdGenerator(100);
  return {
    lessons,
    terms,
    audit,
    record: new RecordClassUseCase(lessons, classes, students, ids, audit),
    get: new GetLessonUseCase(lessons, classes, students, members, audit),
    list: new ListLessonsUseCase(lessons),
    close: new CloseLessonUseCase(
      lessons,
      new FixedClock(new Date('2026-10-04T12:00:00Z')),
      audit,
    ),
    reopen: new ReopenLessonUseCase(lessons, audit),
    report: new GetReportUseCase(
      lessons,
      classes,
      students,
      terms,
      members,
      audit,
    ),
  };
}

const adultos = (date: string, present: number[], visitors = 0, cents = 0) => ({
  date,
  classId: classId(1),
  presentStudentIds: present.map(studentId),
  visitors,
  offeringCents: cents,
});
const where = (date: string) => ({ congregationId: congId(1), date });

describe('o domingo', () => {
  it('a chamada traz os matriculados na data, com nomes; a leitura vai para a trilha sem nomes', async () => {
    const b = await bed();
    const view = await b.get.execute(context, everything, where('2026-10-04'));
    expect(view.status).toBe('OPEN');
    expect(
      view.classes.map((c) => [c.name, c.students.map((s) => s.name)]),
    ).toEqual([
      ['Adultos', ['Ana Souza', 'Bruno Lima', 'Visitante Teste']],
      ['Jovens', ['Carla Dias']],
    ]);
    // Antes da matrícula, ninguém na chamada.
    const before = await b.get.execute(
      context,
      everything,
      where('2026-01-04'),
    );
    expect(before.classes.every((c) => c.students.length === 0)).toBe(true);
    expect(b.audit.entries.map((e) => e.action)).toContain(
      'sunday_school.lesson_viewed',
    );
    expect(JSON.stringify(b.audit.entries)).not.toMatch(/Ana|Bruno|Visitante/);
  });

  it('lança, fecha e não muda mais; reabrir com motivo libera; tudo na trilha', async () => {
    const b = await bed();
    await b.record.execute(
      context,
      everything,
      adultos('2026-10-04', [1, 3], 2, 1500),
    );
    await b.close.execute(context, everything, where('2026-10-04'));
    expect(
      await rejectionOf(() =>
        b.record.execute(context, everything, adultos('2026-10-04', [1])),
      ),
    ).toBeInstanceOf(LessonClosedError);

    await b.reopen.execute(context, everything, {
      ...where('2026-10-04'),
      reason: 'Faltou o Bruno',
    });
    await b.record.execute(
      context,
      everything,
      adultos('2026-10-04', [1, 2, 3], 2, 1500),
    );
    const [summary] = await b.list.execute(context, everything, {
      congregationId: congId(1),
    });
    expect(summary).toEqual({
      date: '2026-10-04',
      status: 'OPEN',
      classes: 1,
      present: 3,
      visitors: 2,
      offeringCents: 1500,
    });
    expect(
      b.audit.entries
        .map((e) => e.action)
        .filter((a) => a !== 'sunday_school.member_names_viewed'),
    ).toEqual([
      'sunday_school.class_recorded',
      'sunday_school.lesson_closed',
      'sunday_school.lesson_reopened',
      'sunday_school.class_recorded',
    ]);
    expect(JSON.stringify(b.audit.entries)).not.toContain('Faltou');
  });

  it('aluno de outra classe (ou ainda não matriculado na data) não entra na chamada', async () => {
    const b = await bed();
    // O aluno 4 (Carla) é dos Jovens.
    expect(
      await rejectionOf(() =>
        b.record.execute(context, everything, adultos('2026-10-04', [4])),
      ),
    ).toMatchObject({ field: 'presentStudentIds' });
    // Antes de 01/02 ninguém estava matriculado.
    expect(
      await rejectionOf(() =>
        b.record.execute(context, everything, adultos('2026-01-04', [1])),
      ),
    ).toMatchObject({ field: 'presentStudentIds' });
  });

  it('quem lança não fecha sem a permissão; quem só lê não lança; fora do escopo é "não existe"', async () => {
    const b = await bed();
    await b.record.execute(context, writerOnly, adultos('2026-10-04', [1]));
    expect(
      await rejectionOf(() =>
        b.close.execute(context, writerOnly, where('2026-10-04')),
      ),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
    expect(
      await rejectionOf(() =>
        b.record.execute(context, readOnly, adultos('2026-10-04', [1])),
      ),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
    expect(
      await rejectionOf(() =>
        b.get.execute(context, access([congId(2)]), where('2026-10-04')),
      ),
    ).toBeInstanceOf(LessonNotFoundError);
    // Fechar um domingo que não existe.
    expect(
      await rejectionOf(() =>
        b.close.execute(context, everything, where('2026-12-25')),
      ),
    ).toBeInstanceOf(LessonNotFoundError);
  });
});

describe('Relatório Dominical', () => {
  it('cargos vigentes NA DATA, quadro das classes com total e a comparação com o domingo anterior', async () => {
    const b = await bed();
    // Ana foi superintendente até 30/09; Bruno a partir de 01/10. Secretária: Carla, desde janeiro.
    await b.terms.add(
      aTerm(1, {
        role: 'SUPERINTENDENT_1',
        memberId: memberRef(1),
        from: '2026-01-01',
        until: '2026-09-30',
      }),
    );
    await b.terms.add(
      aTerm(2, {
        role: 'SUPERINTENDENT_1',
        memberId: memberRef(2),
        from: '2026-10-01',
      }),
    );
    await b.terms.add(aTerm(3, { role: 'SECRETARY', memberId: memberRef(3) }));

    await b.record.execute(
      context,
      everything,
      adultos('2026-09-27', [1], 1, 500),
    );
    await b.record.execute(
      context,
      everything,
      adultos('2026-10-04', [1, 2], 2, 1500),
    );
    await b.record.execute(context, everything, {
      date: '2026-10-04',
      classId: classId(2),
      presentStudentIds: [studentId(4)],
      visitors: 0,
      offeringCents: 300,
    });

    const report = await b.report.execute(
      context,
      everything,
      where('2026-10-04'),
    );
    expect(report.officers).toEqual([
      { role: 'SUPERINTENDENT_1', memberName: 'Bruno Lima' },
      { role: 'SECRETARY', memberName: 'Carla Dias' },
    ]);
    expect(
      report.classes.map((c) => [
        c.name,
        c.enrolled,
        c.present,
        c.absent,
        c.visitors,
        c.total,
        c.offeringCents,
      ]),
    ).toEqual([
      ['Adultos', 3, 2, 1, 2, 4, 1500],
      ['Jovens', 1, 1, 0, 0, 1, 300],
    ]);
    expect(report.total).toMatchObject({
      enrolled: 4,
      present: 3,
      total: 5,
      offeringCents: 1800,
    });
    expect(report.previous?.date).toBe('2026-09-27');
    expect(report.previous?.total).toMatchObject({
      present: 1,
      visitors: 1,
      offeringCents: 500,
    });

    // No domingo antigo, o superintendente era a Ana.
    const old = await b.report.execute(
      context,
      everything,
      where('2026-09-27'),
    );
    expect(old.officers[0]?.memberName).toBe('Ana Souza');
    expect(old.previous).toBeNull();
  });

  it('sem lançamento não há relatório', async () => {
    const b = await bed();
    expect(
      await rejectionOf(() =>
        b.report.execute(context, everything, where('2026-10-04')),
      ),
    ).toBeInstanceOf(LessonNotFoundError);
  });
});
