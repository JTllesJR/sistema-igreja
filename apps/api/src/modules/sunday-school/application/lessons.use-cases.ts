import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { Clock } from '../../../shared/application/clock.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import {
  ClassNotFoundError,
  LessonNotFoundError,
  SundaySchoolAccessDeniedError,
} from '../domain/errors.js';
import { ClassId, LessonId, StudentId } from '../domain/ids.js';
import {
  type ClassNumbers,
  type ClassRecord,
  Lesson,
  classNumbers,
  sumNumbers,
} from '../domain/lesson.js';
import type { Student } from '../domain/student.js';
import type {
  ClassRepository,
  LessonRepository,
  StudentRepository,
  TermRepository,
} from '../domain/sunday-school.repositories.js';
import type { TermRole } from '../domain/term.js';
import { memberNames } from './common.js';
import type { MemberDirectory, SundaySchoolAccess } from './ports.js';

const RECENT = 12;
const OFFICES: readonly TermRole[] = [
  'SUPERINTENDENT_1',
  'SUPERINTENDENT_2',
  'SUPERINTENDENT_3',
  'SECRETARY',
];

const date = (raw: string) => CalendarDate.parse(raw, 'date');

function readable(access: SundaySchoolAccess, raw: string): CongregationId {
  const congregationId = CongregationId.of(raw);
  // Fora do escopo é "não existe": a mesma resposta que um domingo sem lançamento.
  if (!access.canRead(congregationId)) throw new LessonNotFoundError();
  return congregationId;
}

/** Quem estava matriculado em cada classe NAQUELE dia (os matriculados do domingo). */
function enrolledOn(students: readonly Student[], day: CalendarDate) {
  const byClass = new Map<ClassId, Student[]>();
  for (const s of students) {
    const classId = s.classOn(day);
    if (classId) byClass.set(classId, [...(byClass.get(classId) ?? []), s]);
  }
  return byClass;
}

export interface LessonSummaryView {
  date: string;
  status: 'OPEN' | 'CLOSED';
  classes: number;
  present: number;
  visitors: number;
  offeringCents: number;
}

/** Os domingos recentes da congregação (mais recente primeiro), com os números somados. */
export class ListLessonsUseCase {
  constructor(private readonly lessons: LessonRepository) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId: string },
  ): Promise<LessonSummaryView[]> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canRead(congregationId)) return [];
    const found = await this.lessons.listRecent(
      context.organizationId,
      congregationId,
      RECENT,
    );
    return found.map((l) => {
      const records = [...l.records.values()];
      return {
        date: l.date.value,
        status: l.status,
        classes: records.length,
        present: records.reduce((n, r) => n + r.presentStudentIds.length, 0),
        visitors: records.reduce((n, r) => n + r.visitors, 0),
        offeringCents: records.reduce((n, r) => n + r.offeringCents, 0),
      };
    });
  }
}

const copyOf = (r: ClassRecord | undefined) =>
  r ? { ...r, presentStudentIds: [...r.presentStudentIds] } : null;

export interface LessonView {
  date: string;
  congregationId: string;
  status: 'OPEN' | 'CLOSED';
  closedAt: string | null;
  reopenReason: string | null;
  canWrite: boolean;
  canClose: boolean;
  classes: {
    classId: string;
    name: string;
    /** Os matriculados naquela data, em ordem de nome (a chamada). */
    students: { id: string; name: string | null }[];
    record: {
      presentStudentIds: string[];
      visitors: number;
      offeringCents: number;
    } | null;
  }[];
}

/**
 * O domingo para lançar: cada classe com a chamada (os matriculados naquela data) e o que já foi lançado. Um domingo
 * ainda sem lançamento vem aberto e vazio. Revela nomes de alunos: a leitura vai para a trilha (ADR 0006 e 0013).
 */
export class GetLessonUseCase {
  constructor(
    private readonly lessons: LessonRepository,
    private readonly classes: ClassRepository,
    private readonly students: StudentRepository,
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId: string; date: string },
  ): Promise<LessonView> {
    const congregationId = readable(access, query.congregationId);
    const day = date(query.date);
    const [lesson, classes, students] = await Promise.all([
      this.lessons.findByDate(
        context.organizationId,
        congregationId,
        day.value,
      ),
      this.classes.list(context.organizationId, [congregationId]),
      this.students.list(context.organizationId, [congregationId]),
    ]);
    const byClass = enrolledOn(students, day);
    const memberIds = [...byClass.values()]
      .flat()
      .flatMap((s) =>
        s.identity.kind === 'MEMBER' ? [s.identity.memberId] : [],
      );
    const names = await memberNames(
      this.members,
      this.audit,
      context,
      memberIds,
      'sunday_school.member_names_viewed',
    );
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.lesson_viewed',
      entity: 'sunday_school_lesson',
      entityId: lesson?.id ?? null,
      metadata: { date: day.value },
    });

    const nameOf = (s: Student) =>
      s.identity.kind === 'GUEST'
        ? s.identity.name
        : (names.get(s.identity.memberId) ?? null);
    // As classes ativas, mais as arquivadas que já têm lançamento neste domingo.
    const shown = classes.filter((c) => c.active || lesson?.records.has(c.id));
    return {
      date: day.value,
      congregationId,
      status: lesson?.status ?? 'OPEN',
      closedAt: lesson?.closedAt?.toISOString() ?? null,
      reopenReason: lesson?.reopenReason ?? null,
      canWrite: access.canWrite(congregationId),
      canClose: access.canClose(congregationId),
      classes: shown.map((c) => ({
        classId: c.id,
        name: c.name,
        students: (byClass.get(c.id) ?? [])
          .map((s) => ({ id: s.id, name: nameOf(s) }))
          .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR')),
        record: copyOf(lesson?.records.get(c.id)),
      })),
    };
  }
}

export interface RecordClassCommand {
  date: string;
  classId: string;
  presentStudentIds: readonly string[];
  visitors: number;
  offeringCents: number;
}

/** EBD-01: lança (ou relança) uma classe num domingo; o domingo nasce no primeiro lançamento. */
export class RecordClassUseCase {
  constructor(
    private readonly lessons: LessonRepository,
    private readonly classes: ClassRepository,
    private readonly students: StudentRepository,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    command: RecordClassCommand,
  ): Promise<void> {
    const day = date(command.date);
    const schoolClass = await this.classes.findById(
      context.organizationId,
      ClassId.of(command.classId),
    );
    if (!schoolClass || !access.canRead(schoolClass.congregationId)) {
      throw new ClassNotFoundError();
    }
    const congregationId = schoolClass.congregationId;
    if (!access.canWrite(congregationId)) {
      throw new SundaySchoolAccessDeniedError();
    }
    const enrolled = new Set(
      (await this.students.list(context.organizationId, [congregationId]))
        .filter((s) => s.classOn(day) === schoolClass.id)
        .map((s) => s.id),
    );
    const existing = await this.lessons.findByDate(
      context.organizationId,
      congregationId,
      day.value,
    );
    const lesson =
      existing ??
      Lesson.open({
        id: LessonId.of(this.ids.next()),
        organizationId: context.organizationId,
        congregationId,
        date: day,
      });
    lesson.record(
      schoolClass.id,
      {
        presentStudentIds: command.presentStudentIds.map((id) =>
          StudentId.of(id),
        ),
        visitors: command.visitors,
        offeringCents: command.offeringCents,
      },
      enrolled,
    );
    await (existing ? this.lessons.save(lesson) : this.lessons.add(lesson));
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.class_recorded',
      entity: 'sunday_school_lesson',
      entityId: lesson.id,
      metadata: { classId: schoolClass.id, date: day.value },
    });
  }
}

async function closable(
  lessons: LessonRepository,
  context: RequestContext,
  access: SundaySchoolAccess,
  query: { congregationId: string; date: string },
): Promise<Lesson> {
  const congregationId = readable(access, query.congregationId);
  if (!access.canClose(congregationId)) {
    throw new SundaySchoolAccessDeniedError();
  }
  const lesson = await lessons.findByDate(
    context.organizationId,
    congregationId,
    date(query.date).value,
  );
  if (!lesson) throw new LessonNotFoundError();
  return lesson;
}

/** EBD-05: o secretário fecha o domingo; fechado, nada muda. */
export class CloseLessonUseCase {
  constructor(
    private readonly lessons: LessonRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId: string; date: string },
  ): Promise<void> {
    const lesson = await closable(this.lessons, context, access, query);
    lesson.close(context.actorId, this.clock.now());
    await this.lessons.save(lesson);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.lesson_closed',
      entity: 'sunday_school_lesson',
      entityId: lesson.id,
      metadata: { date: lesson.date.value },
    });
  }
}

/** Reabre para corrigir: só com a permissão e um motivo (que fica no domingo; a trilha leva só a data). */
export class ReopenLessonUseCase {
  constructor(
    private readonly lessons: LessonRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    command: { congregationId: string; date: string; reason: string },
  ): Promise<void> {
    const lesson = await closable(this.lessons, context, access, command);
    lesson.reopen(command.reason);
    await this.lessons.save(lesson);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.lesson_reopened',
      entity: 'sunday_school_lesson',
      entityId: lesson.id,
      metadata: { date: lesson.date.value },
    });
  }
}

export interface ReportView {
  date: string;
  congregationId: string;
  status: 'OPEN' | 'CLOSED';
  /** Quem ocupava cada cargo NAQUELE dia (ADR 0025, item 3); cargo vago fica de fora. */
  officers: { role: TermRole; memberName: string | null }[];
  classes: ({ classId: string; name: string } & ClassNumbers)[];
  total: ClassNumbers;
  /** O domingo anterior que tem lançamentos, para comparar; `null` se este é o primeiro. */
  previous: {
    date: string;
    classes: ({ classId: string } & ClassNumbers)[];
    total: ClassNumbers;
  } | null;
}

/**
 * O Relatório Dominical (ADR 0025, item 8): os mandatos vigentes na data, o quadro das classes e a comparação com o
 * domingo anterior que tenha lançamentos. Mostra nomes só dos cargos (a leitura vai para a trilha), nunca de alunos.
 */
export class GetReportUseCase {
  constructor(
    private readonly lessons: LessonRepository,
    private readonly classes: ClassRepository,
    private readonly students: StudentRepository,
    private readonly terms: TermRepository,
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId: string; date: string },
  ): Promise<ReportView> {
    const congregationId = readable(access, query.congregationId);
    const day = date(query.date);
    const org = context.organizationId;
    const lesson = await this.lessons.findByDate(
      org,
      congregationId,
      day.value,
    );
    if (!lesson || lesson.records.size === 0) throw new LessonNotFoundError();
    const [classes, students, terms, previous] = await Promise.all([
      this.classes.list(org, [congregationId]),
      this.students.list(org, [congregationId]),
      this.terms.list(org, [congregationId]),
      this.lessons.findPrevious(org, congregationId, day.value),
    ]);

    const rowsFor = (l: Lesson) => {
      const byClass = enrolledOn(students, l.date);
      return classes
        .filter(
          (c) => l.records.has(c.id) || (byClass.get(c.id)?.length ?? 0) > 0,
        )
        .map((c) => ({
          classId: c.id,
          name: c.name,
          ...classNumbers(l.records.get(c.id), byClass.get(c.id)?.length ?? 0),
        }));
    };

    const officerTerms = OFFICES.flatMap((role) => {
      const t = terms.find((t) => t.role === role && t.activeOn(day));
      return t ? [t] : [];
    });
    const names = await memberNames(
      this.members,
      this.audit,
      context,
      officerTerms.map((t) => t.memberId),
      'sunday_school.member_names_viewed',
    );

    const rows = rowsFor(lesson);
    const previousRows = previous ? rowsFor(previous) : [];
    return {
      date: day.value,
      congregationId,
      status: lesson.status,
      officers: officerTerms.map((t) => ({
        role: t.role,
        memberName: names.get(t.memberId) ?? null,
      })),
      classes: rows,
      total: sumNumbers(rows),
      previous: previous
        ? {
            date: previous.date.value,
            classes: previousRows.map(({ name: _name, ...numbers }) => numbers),
            total: sumNumbers(previousRows),
          }
        : null,
    };
  }
}
