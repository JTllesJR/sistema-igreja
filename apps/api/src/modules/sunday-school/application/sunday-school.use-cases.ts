import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import {
  ClassNotFoundError,
  MemberUnavailableError,
  StudentNotFoundError,
  SundaySchoolAccessDeniedError,
  TermNotFoundError,
  TermOverlapError,
} from '../domain/errors.js';
import { ClassId, MemberRef, StudentId, TermId } from '../domain/ids.js';
import { SchoolClass } from '../domain/school-class.js';
import { Student, type StudentIdentity } from '../domain/student.js';
import type {
  ClassRepository,
  StudentRepository,
  TermRepository,
} from '../domain/sunday-school.repositories.js';
import { Term, type TermRole } from '../domain/term.js';
import {
  activeClassOf,
  memberNames,
  readScope,
  writable,
  writableCongregation,
} from './common.js';
import type {
  CongregationDirectory,
  MemberDirectory,
  SundaySchoolAccess,
} from './ports.js';

const MAX_SEARCH = 20;

// --- Visões ------------------------------------------------------------------------------------------------------------

export interface ClassView {
  id: string;
  congregationId: string;
  name: string;
  active: boolean;
  canEdit: boolean;
}

const toClassView = (c: SchoolClass, canEdit: boolean): ClassView => ({
  id: c.id,
  congregationId: c.congregationId,
  name: c.name,
  active: c.active,
  canEdit,
});

export interface StudentView {
  id: string;
  congregationId: string;
  kind: 'MEMBER' | 'GUEST';
  /** Membro: do cadastro de membros (`null` se foi anonimizado lá). Não membro: o daqui. */
  name: string | null;
  memberId: string | null;
  /** Só do não membro (o telefone do membro fica no cadastro de membros). */
  phone: string | null;
  /** A classe da matrícula em aberto. */
  classId: string | null;
  enrollments: { classId: string; from: string; until: string | null }[];
  canEdit: boolean;
}

function toStudentView(
  s: Student,
  names: ReadonlyMap<string, string>,
  canEdit: boolean,
): StudentView {
  const identity = s.identity;
  return {
    id: s.id,
    congregationId: s.congregationId,
    kind: identity.kind,
    name:
      identity.kind === 'GUEST'
        ? identity.name
        : (names.get(identity.memberId) ?? null),
    memberId: identity.kind === 'MEMBER' ? identity.memberId : null,
    phone: identity.kind === 'GUEST' ? identity.phone : null,
    classId: s.current?.classId ?? null,
    enrollments: s.enrollments.map((e) => ({
      classId: e.classId,
      from: e.from.value,
      until: e.until?.value ?? null,
    })),
    canEdit,
  };
}

export interface TermView {
  id: string;
  congregationId: string;
  role: TermRole;
  memberId: string;
  memberName: string | null;
  classId: string | null;
  from: string;
  until: string | null;
  canEdit: boolean;
}

const toTermView = (
  t: Term,
  names: ReadonlyMap<string, string>,
  canEdit: boolean,
): TermView => ({
  id: t.id,
  congregationId: t.congregationId,
  role: t.role,
  memberId: t.memberId,
  memberName: names.get(t.memberId) ?? null,
  classId: t.classId,
  from: t.from.value,
  until: t.until?.value ?? null,
  canEdit,
});

/** O membro existe nesta igreja, não foi anonimizado e congrega NESTA congregação. */
async function memberOf(
  members: MemberDirectory,
  context: RequestContext,
  congregationId: string,
  raw: string,
): Promise<MemberRef> {
  const memberId = MemberRef.of(raw);
  const [found] = await members.findMany(context.organizationId, [memberId]);
  if (!found || found.congregationId !== congregationId) {
    throw new MemberUnavailableError();
  }
  return memberId;
}

const date = (raw: string, field: string) => CalendarDate.parse(raw, field);

// --- Classes (EBD-C-01) ------------------------------------------------------------------------------------------------

export class ListClassesUseCase {
  constructor(private readonly classes: ClassRepository) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId?: string },
  ): Promise<ClassView[]> {
    const found = await this.classes.list(
      context.organizationId,
      readScope(access, query.congregationId),
    );
    return found.map((c) => toClassView(c, access.canWrite(c.congregationId)));
  }
}

export class CreateClassUseCase {
  constructor(
    private readonly classes: ClassRepository,
    private readonly directory: CongregationDirectory,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    command: { congregationId: string; name: string },
  ): Promise<ClassView> {
    const congregationId = await writableCongregation(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const created = SchoolClass.create({
      id: ClassId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      name: command.name,
    });
    await this.classes.add(created);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.class_created',
      entity: 'sunday_school_class',
      entityId: created.id,
      metadata: { congregationId },
    });
    return toClassView(created, true);
  }
}

/** Renomeia e arquiva (ou reativa). */
export class UpdateClassUseCase {
  constructor(
    private readonly classes: ClassRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    id: string,
    command: { name: string; active: boolean },
  ): Promise<ClassView> {
    const found = writable(
      await this.classes.findById(context.organizationId, ClassId.of(id)),
      access,
      () => new ClassNotFoundError(),
    );
    found.rename(command.name);
    found.setActive(command.active);
    await this.classes.save(found);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.class_updated',
      entity: 'sunday_school_class',
      entityId: found.id,
      metadata: { active: command.active },
    });
    return toClassView(found, true);
  }
}

// --- Alunos e matrícula (EBD-C-02) -------------------------------------------------------------------------------------

export class ListStudentsUseCase {
  constructor(
    private readonly students: StudentRepository,
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  /** `classId`: só os matriculados nela hoje (matrícula em aberto). Ordem de nome. */
  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId?: string; classId?: string },
  ): Promise<StudentView[]> {
    let found = await this.students.list(
      context.organizationId,
      readScope(access, query.congregationId),
    );
    if (query.classId !== undefined) {
      const classId = ClassId.of(query.classId);
      found = found.filter((s) => s.current?.classId === classId);
    }
    const memberIds = found.flatMap((s) =>
      s.identity.kind === 'MEMBER' ? [s.identity.memberId] : [],
    );
    const names = await memberNames(
      this.members,
      this.audit,
      context,
      memberIds,
      'sunday_school.member_names_viewed',
    );
    // A lista tem nome e telefone de quem não é membro: dado pessoal, a leitura vai para a trilha (ADR 0006).
    if (found.some((s) => s.identity.kind === 'GUEST')) {
      await this.audit.record({
        organizationId: context.organizationId,
        actorId: context.actorId,
        action: 'sunday_school.students_listed',
        entity: 'sunday_school_student',
        entityId: null,
        metadata: { returned: found.length },
      });
    }
    return found
      .map((s) => toStudentView(s, names, access.canWrite(s.congregationId)))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR'));
  }
}

export interface CreateStudentCommand {
  congregationId: string;
  classId: string;
  /** Início da matrícula. */
  from: string;
  /** Membro (`memberId`) ou não membro (`name` e `phone`). */
  memberId: string | null;
  name: string | null;
  phone: string | null;
}

export class CreateStudentUseCase {
  constructor(
    private readonly students: StudentRepository,
    private readonly classes: ClassRepository,
    private readonly directory: CongregationDirectory,
    private readonly members: MemberDirectory,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    command: CreateStudentCommand,
  ): Promise<{ id: string }> {
    const congregationId = await writableCongregation(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const from = date(command.from, 'from');
    const schoolClass = await activeClassOf(
      this.classes,
      context,
      congregationId,
      command.classId,
    );
    let identity: StudentIdentity;
    if (command.memberId !== null) {
      identity = {
        kind: 'MEMBER',
        memberId: await memberOf(
          this.members,
          context,
          congregationId,
          command.memberId,
        ),
      };
    } else {
      if (command.name === null) {
        throw new ValidationError('name', 'Informe o nome do aluno.');
      }
      identity = { kind: 'GUEST', name: command.name, phone: command.phone };
    }
    const student = Student.create({
      id: StudentId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      identity,
      classId: schoolClass.id,
      from,
    });
    await this.students.add(student);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.student_registered',
      entity: 'sunday_school_student',
      entityId: student.id,
      metadata: { kind: identity.kind, classId: schoolClass.id },
    });
    return { id: student.id };
  }
}

async function writableStudent(
  students: StudentRepository,
  context: RequestContext,
  access: SundaySchoolAccess,
  id: string,
): Promise<Student> {
  return writable(
    await students.findById(context.organizationId, StudentId.of(id)),
    access,
    () => new StudentNotFoundError(),
  );
}

/** Corrige nome e telefone de quem não é membro. */
export class UpdateGuestUseCase {
  constructor(
    private readonly students: StudentRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    id: string,
    command: { name: string; phone: string | null },
  ): Promise<void> {
    const student = await writableStudent(this.students, context, access, id);
    student.updateGuest(command.name, command.phone);
    await this.students.save(student);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.student_updated',
      entity: 'sunday_school_student',
      entityId: student.id,
    });
  }
}

/** Muda de classe a partir de `date`; `classId` nulo = sai da EBD (`date` é o último dia). */
export class MoveStudentUseCase {
  constructor(
    private readonly students: StudentRepository,
    private readonly classes: ClassRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    id: string,
    command: { classId: string | null; date: string },
  ): Promise<void> {
    const student = await writableStudent(this.students, context, access, id);
    const on = date(command.date, 'date');
    if (command.classId === null) {
      student.leave(on);
    } else {
      const target = await activeClassOf(
        this.classes,
        context,
        student.congregationId,
        command.classId,
      );
      student.enroll(target.id, on);
    }
    await this.students.save(student);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action:
        command.classId === null
          ? 'sunday_school.student_left'
          : 'sunday_school.student_moved',
      entity: 'sunday_school_student',
      entityId: student.id,
      metadata: { classId: command.classId, date: on.value },
    });
  }
}

/** LGPD: apaga nome e telefone do não membro (ADR 0025, item 2). */
export class AnonymizeStudentUseCase {
  constructor(
    private readonly students: StudentRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    id: string,
  ): Promise<void> {
    const student = await writableStudent(this.students, context, access, id);
    student.anonymize();
    await this.students.save(student);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.student_anonymized',
      entity: 'sunday_school_student',
      entityId: student.id,
    });
  }
}

/** Para escolher um membro (aluno, professor, cargo): busca mínima, só na congregação em que o usuário escreve. */
export class SearchMembersUseCase {
  constructor(
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId: string; search: string },
  ): Promise<{ id: string; fullName: string }[]> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canWrite(congregationId)) {
      throw new SundaySchoolAccessDeniedError();
    }
    const search = query.search.trim();
    if (search.length < 2 || search.length > 100) {
      throw new ValidationError(
        'search',
        'A busca deve ter entre 2 e 100 caracteres.',
      );
    }
    const found = await this.members.search(context.organizationId, {
      congregationIds: [congregationId],
      term: search,
      limit: MAX_SEARCH,
    });
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.members_searched',
      entity: 'member',
      entityId: null,
      metadata: { returned: found.length },
    });
    return found.map((m) => ({ id: m.id, fullName: m.fullName }));
  }
}

// --- Mandatos: cargos e professores (EBD-C-03 a 06) --------------------------------------------------------------------

export class ListTermsUseCase {
  constructor(
    private readonly terms: TermRepository,
    private readonly members: MemberDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId?: string },
  ): Promise<TermView[]> {
    const found = await this.terms.list(
      context.organizationId,
      readScope(access, query.congregationId),
    );
    const names = await memberNames(
      this.members,
      this.audit,
      context,
      found.map((t) => t.memberId),
      'sunday_school.member_names_viewed',
    );
    return found.map((t) =>
      toTermView(t, names, access.canWrite(t.congregationId)),
    );
  }
}

export interface StartTermCommand {
  congregationId: string;
  role: TermRole;
  memberId: string;
  classId: string | null;
  from: string;
  until: string | null;
}

export class StartTermUseCase {
  constructor(
    private readonly terms: TermRepository,
    private readonly classes: ClassRepository,
    private readonly directory: CongregationDirectory,
    private readonly members: MemberDirectory,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    command: StartTermCommand,
  ): Promise<{ id: string }> {
    const congregationId = await writableCongregation(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const classId =
      command.classId === null
        ? null
        : (
            await activeClassOf(
              this.classes,
              context,
              congregationId,
              command.classId,
            )
          ).id;
    const term = Term.create({
      id: TermId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      role: command.role,
      memberId: await memberOf(
        this.members,
        context,
        congregationId,
        command.memberId,
      ),
      classId,
      from: date(command.from, 'from'),
      until: command.until === null ? null : date(command.until, 'until'),
    });
    // shortcut: a sobreposição é conferida aqui, não no banco (duas gravações simultâneas passariam); um índice de
    // exclusão (btree_gist) resolve se acontecer na prática.
    const existing = await this.terms.list(context.organizationId, [
      congregationId,
    ]);
    if (existing.some((other) => term.conflictsWith(other))) {
      throw new TermOverlapError();
    }
    await this.terms.add(term);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.term_started',
      entity: 'sunday_school_term',
      entityId: term.id,
      metadata: { role: term.role, from: term.from.value },
    });
    return { id: term.id };
  }
}

export class EndTermUseCase {
  constructor(
    private readonly terms: TermRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    id: string,
    command: { until: string },
  ): Promise<void> {
    const term = writable(
      await this.terms.findById(context.organizationId, TermId.of(id)),
      access,
      () => new TermNotFoundError(),
    );
    term.end(date(command.until, 'until'));
    await this.terms.save(term);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.term_ended',
      entity: 'sunday_school_term',
      entityId: term.id,
      metadata: { until: command.until },
    });
  }
}
