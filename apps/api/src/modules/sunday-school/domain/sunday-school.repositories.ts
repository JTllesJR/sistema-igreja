import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type { CashEntry } from './cash.js';
import type {
  CashEntryId,
  ClassId,
  MagazineMovementId,
  StudentId,
  TermId,
} from './ids.js';
import type { MagazineMovement } from './magazine.js';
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
  /** Os domingos FECHADOS da congregação (as ofertas do caixa, ADR 0025, item 5). */
  listClosed(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<Lesson[]>;
  /** Os domingos mais recentes primeiro. */
  listRecent(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    limit: number,
  ): Promise<Lesson[]>;
}

export interface CashRepository {
  /** Um estorno por lançamento: o segundo = `NotReversibleError` (índice único no banco). */
  add(entry: CashEntry): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: CashEntryId,
  ): Promise<CashEntry | null>;
  /** Todos os lançamentos avulsos da congregação. */
  list(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<CashEntry[]>;
}

export interface MagazineRepository {
  add(movement: MagazineMovement): Promise<void>;
  remove(organizationId: OrganizationId, id: MagazineMovementId): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: MagazineMovementId,
  ): Promise<MagazineMovement | null>;
  /** Os movimentos do trimestre na congregação, na ordem em que foram lançados. */
  list(
    organizationId: OrganizationId,
    congregationId: CongregationId,
    quarter: string,
  ): Promise<MagazineMovement[]>;
}
