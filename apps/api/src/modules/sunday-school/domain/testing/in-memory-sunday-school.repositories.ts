import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../../shared/domain/text.js';
import {
  ClassNameInUseError,
  ClassNotFoundError,
  NotReversibleError,
  LessonNotFoundError,
  StudentAlreadyExistsError,
  StudentNotFoundError,
  TermNotFoundError,
} from '../errors.js';
import type { CashEntry } from '../cash.js';
import type {
  CashEntryId,
  ClassId,
  MagazineMovementId,
  StudentId,
  TermId,
} from '../ids.js';
import type { MagazineMovement } from '../magazine.js';
import { Lesson } from '../lesson.js';
import { SchoolClass } from '../school-class.js';
import { Student } from '../student.js';
import type {
  CashRepository,
  ClassRepository,
  CongregationScope,
  LessonRepository,
  MagazineRepository,
  StudentRepository,
  TermRepository,
} from '../sunday-school.repositories.js';
import { Term } from '../term.js';

const inScope = (
  item: { organizationId: OrganizationId; congregationId: string },
  organizationId: OrganizationId,
  scope: CongregationScope,
) =>
  item.organizationId === organizationId &&
  (scope === null || scope.includes(item.congregationId as never));

/**
 * Guarda cópias (alterar o que se leu não muda o guardado sem `save`, como no banco) e aplica o travamento otimista.
 * `copy` recria o agregado na versão dada.
 */
class Store<
  T extends { id: string; organizationId: OrganizationId; version: number },
> {
  readonly items = new Map<string, T>();

  constructor(
    private readonly copy: (item: T, version: number) => T,
    private readonly notFound: () => Error,
  ) {}

  add(item: T): void {
    this.items.set(item.id, this.copy(item, 0));
  }

  save(item: T): Promise<void> {
    const current = this.items.get(item.id);
    if (!current || current.organizationId !== item.organizationId) {
      return Promise.reject(this.notFound());
    }
    if (current.version !== item.version) {
      return Promise.reject(new ConcurrencyConflictError());
    }
    this.items.set(item.id, this.copy(item, item.version + 1));
    return Promise.resolve();
  }

  find(organizationId: OrganizationId, id: string): T | null {
    const current = this.items.get(id);
    return current?.organizationId === organizationId
      ? this.copy(current, current.version)
      : null;
  }

  all(): T[] {
    return [...this.items.values()].map((i) => this.copy(i, i.version));
  }
}

export class InMemoryClassRepository implements ClassRepository {
  readonly #store = new Store<SchoolClass>(
    (c, version) =>
      SchoolClass.restore({
        id: c.id,
        organizationId: c.organizationId,
        congregationId: c.congregationId,
        name: c.name,
        active: c.active,
        version,
      }),
    () => new ClassNotFoundError(),
  );

  #nameTaken(c: SchoolClass): boolean {
    return [...this.#store.items.values()].some(
      (other) =>
        other.id !== c.id &&
        other.organizationId === c.organizationId &&
        other.congregationId === c.congregationId &&
        comparisonKey(other.name) === comparisonKey(c.name),
    );
  }

  add(schoolClass: SchoolClass): Promise<void> {
    if (this.#nameTaken(schoolClass)) {
      return Promise.reject(new ClassNameInUseError());
    }
    this.#store.add(schoolClass);
    return Promise.resolve();
  }

  save(schoolClass: SchoolClass): Promise<void> {
    if (this.#nameTaken(schoolClass)) {
      return Promise.reject(new ClassNameInUseError());
    }
    return this.#store.save(schoolClass);
  }

  findById(organizationId: OrganizationId, id: ClassId) {
    return Promise.resolve(this.#store.find(organizationId, id));
  }

  list(organizationId: OrganizationId, scope: CongregationScope) {
    return Promise.resolve(
      this.#store
        .all()
        .filter((c) => inScope(c, organizationId, scope))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    );
  }
}

const copyStudent = (s: Student, version: number) =>
  Student.restore({
    id: s.id,
    organizationId: s.organizationId,
    congregationId: s.congregationId,
    identity: { ...s.identity },
    enrollments: s.enrollments.map((e) => ({ ...e })),
    version,
  });

export class InMemoryStudentRepository implements StudentRepository {
  readonly #store = new Store<Student>(
    copyStudent,
    () => new StudentNotFoundError(),
  );

  add(student: Student): Promise<void> {
    const identity = student.identity;
    if (
      identity.kind === 'MEMBER' &&
      [...this.#store.items.values()].some(
        (other) =>
          other.organizationId === student.organizationId &&
          other.congregationId === student.congregationId &&
          other.identity.kind === 'MEMBER' &&
          other.identity.memberId === identity.memberId,
      )
    ) {
      return Promise.reject(new StudentAlreadyExistsError());
    }
    this.#store.add(student);
    return Promise.resolve();
  }

  save(student: Student): Promise<void> {
    return this.#store.save(student);
  }

  findById(organizationId: OrganizationId, id: StudentId) {
    return Promise.resolve(this.#store.find(organizationId, id));
  }

  list(organizationId: OrganizationId, scope: CongregationScope) {
    return Promise.resolve(
      this.#store.all().filter((s) => inScope(s, organizationId, scope)),
    );
  }
}

const copyTerm = (t: Term, version: number) =>
  Term.restore({
    id: t.id,
    organizationId: t.organizationId,
    congregationId: t.congregationId,
    role: t.role,
    memberId: t.memberId,
    classId: t.classId,
    from: t.from,
    until: t.until,
    version,
  });

export class InMemoryTermRepository implements TermRepository {
  readonly #store = new Store<Term>(copyTerm, () => new TermNotFoundError());

  add(term: Term): Promise<void> {
    this.#store.add(term);
    return Promise.resolve();
  }

  save(term: Term): Promise<void> {
    return this.#store.save(term);
  }

  findById(organizationId: OrganizationId, id: TermId) {
    return Promise.resolve(this.#store.find(organizationId, id));
  }

  list(organizationId: OrganizationId, scope: CongregationScope) {
    return Promise.resolve(
      this.#store
        .all()
        .filter((t) => inScope(t, organizationId, scope))
        .sort((a, b) => a.from.value.localeCompare(b.from.value)),
    );
  }
}

const copyLesson = (l: Lesson, version: number) =>
  Lesson.restore({
    id: l.id,
    organizationId: l.organizationId,
    congregationId: l.congregationId,
    date: l.date,
    records: new Map(
      [...l.records].map(([classId, r]) => [
        classId,
        { ...r, presentStudentIds: [...r.presentStudentIds] },
      ]),
    ),
    status: l.status,
    closedBy: l.closedBy,
    closedAt: l.closedAt,
    reopenReason: l.reopenReason,
    version,
  });

export class InMemoryLessonRepository implements LessonRepository {
  readonly #store = new Store<Lesson>(
    copyLesson,
    () => new LessonNotFoundError(),
  );

  #of(organizationId: OrganizationId, congregationId: string) {
    return this.#store
      .all()
      .filter(
        (l) =>
          l.organizationId === organizationId &&
          l.congregationId === congregationId,
      );
  }

  add(lesson: Lesson): Promise<void> {
    if (
      this.#of(lesson.organizationId, lesson.congregationId).some(
        (l) => l.date.value === lesson.date.value,
      )
    ) {
      return Promise.reject(new ConcurrencyConflictError());
    }
    this.#store.add(lesson);
    return Promise.resolve();
  }

  save(lesson: Lesson): Promise<void> {
    return this.#store.save(lesson);
  }

  findByDate(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: string,
  ) {
    return Promise.resolve(
      this.#of(organizationId, congregationId).find(
        (l) => l.date.value === date,
      ) ?? null,
    );
  }

  findPrevious(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: string,
  ) {
    return Promise.resolve(
      this.#of(organizationId, congregationId)
        .filter((l) => l.date.value < date && l.records.size > 0)
        .sort((a, b) => b.date.value.localeCompare(a.date.value))[0] ?? null,
    );
  }

  listClosed(organizationId: OrganizationId, congregationId: CongregationId) {
    return Promise.resolve(
      this.#of(organizationId, congregationId).filter(
        (l) => l.status === 'CLOSED',
      ),
    );
  }

  listRecent(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    limit: number,
  ) {
    return Promise.resolve(
      this.#of(organizationId, congregationId)
        .sort((a, b) => b.date.value.localeCompare(a.date.value))
        .slice(0, limit),
    );
  }
}

export class InMemoryCashRepository implements CashRepository {
  readonly #entries: CashEntry[] = [];

  add(entry: CashEntry): Promise<void> {
    if (
      entry.reversesId !== null &&
      this.#entries.some((e) => e.reversesId === entry.reversesId)
    ) {
      return Promise.reject(new NotReversibleError());
    }
    // Imutável: guardar a própria instância é seguro (não tem método que a altere).
    this.#entries.push(entry);
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: CashEntryId) {
    return Promise.resolve(
      this.#entries.find(
        (e) => e.id === id && e.organizationId === organizationId,
      ) ?? null,
    );
  }

  list(organizationId: OrganizationId, congregationId: CongregationId) {
    return Promise.resolve(
      this.#entries.filter(
        (e) =>
          e.organizationId === organizationId &&
          e.congregationId === congregationId,
      ),
    );
  }
}

export class InMemoryMagazineRepository implements MagazineRepository {
  #movements: MagazineMovement[] = [];

  add(movement: MagazineMovement): Promise<void> {
    this.#movements.push(movement);
    return Promise.resolve();
  }

  remove(organizationId: OrganizationId, id: MagazineMovementId) {
    this.#movements = this.#movements.filter(
      (m) => !(m.id === id && m.organizationId === organizationId),
    );
    return Promise.resolve();
  }

  findById(organizationId: OrganizationId, id: MagazineMovementId) {
    return Promise.resolve(
      this.#movements.find(
        (m) => m.id === id && m.organizationId === organizationId,
      ) ?? null,
    );
  }

  list(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    quarter: string,
  ) {
    return Promise.resolve(
      this.#movements.filter(
        (m) =>
          m.organizationId === organizationId &&
          m.congregationId === congregationId &&
          m.quarter === quarter,
      ),
    );
  }
}
