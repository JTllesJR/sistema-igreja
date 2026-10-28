import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type { OrganizationId } from '../../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../../shared/domain/text.js';
import {
  ClassNameInUseError,
  ClassNotFoundError,
  StudentAlreadyExistsError,
  StudentNotFoundError,
  TermNotFoundError,
} from '../errors.js';
import type { ClassId, StudentId, TermId } from '../ids.js';
import { SchoolClass } from '../school-class.js';
import { Student } from '../student.js';
import type {
  ClassRepository,
  CongregationScope,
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
