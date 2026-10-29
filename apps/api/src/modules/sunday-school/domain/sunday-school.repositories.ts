import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type { ClassId, StudentId, TermId } from './ids.js';
import type { SchoolClass } from './school-class.js';
import type { Student } from './student.js';
import type { Lesson } from './lesson.js';
import type { Term } from './term.js';

/** `null` = todas as congregações da igreja; lista vazia = nenhuma. */
export type CongregationScope = readonly CongregationId[] | null;

/**
 * Repositórios da EBD. Todos: `add` grava na versão 0; `save` usa travamento otimista (versão diferente =
 * `ConcurrencyConflictError`; inexistente = o `NotFound` do tipo); `find*` só acha na própria igreja.
 */
export interface ClassRepository {
  /** Nome repetido na congregação (sem caixa nem acento) = `ClassNameInUseError`. */
  add(schoolClass: SchoolClass): Promise<void>;
  save(schoolClass: SchoolClass): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: ClassId,
  ): Promise<SchoolClass | null>;
  /** Em ordem de nome. */
  list(
    organizationId: OrganizationId,
    scope: CongregationScope,
  ): Promise<SchoolClass[]>;
}

export interface StudentRepository {
  /** O mesmo membro duas vezes na congregação = `StudentAlreadyExistsError`. */
  add(student: Student): Promise<void>;
  /** Grava a identidade e as matrículas. */
  save(student: Student): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: StudentId,
  ): Promise<Student | null>;
  /**
   * Todos os alunos das congregações, com as matrículas.
   * shortcut: sem paginação nem filtro no banco (uma EBD tem dezenas de alunos); filtrar no SQL se passar de centenas.
   */
  list(
    organizationId: OrganizationId,
    scope: CongregationScope,
  ): Promise<Student[]>;
}

export interface TermRepository {
  add(term: Term): Promise<void>;
  save(term: Term): Promise<void>;
  findById(organizationId: OrganizationId, id: TermId): Promise<Term | null>;
  /** Em ordem de início (o mais recente por último). */
  list(
    organizationId: OrganizationId,
    scope: CongregationScope,
  ): Promise<Term[]>;
}

export interface LessonRepository {
  /** Um domingo por congregação e data: repetido = `ConcurrencyConflictError` (outra pessoa abriu o mesmo domingo). */
  add(lesson: Lesson): Promise<void>;
  /** Grava situação e lançamentos das classes (substitui os lançamentos). */
  save(lesson: Lesson): Promise<void>;
  findByDate(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: string,
  ): Promise<Lesson | null>;
  /** O último domingo ANTES de `date` que tem algum lançamento (a comparação do Relatório Dominical). */
  findPrevious(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    date: string,
  ): Promise<Lesson | null>;
  /** Os domingos mais recentes primeiro. */
  listRecent(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    limit: number,
  ): Promise<Lesson[]>;
}
