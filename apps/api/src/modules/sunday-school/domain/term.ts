import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type { ClassId, MemberRef, TermId } from './ids.js';

export const TERM_ROLES = [
  'SUPERINTENDENT_1',
  'SUPERINTENDENT_2',
  'SUPERINTENDENT_3',
  'SECRETARY',
  'TEACHER',
] as const;
export type TermRole = (typeof TERM_ROLES)[number];

/**
 * Mandato: um membro num cargo da EBD (superintendente, secretário) ou como professor de uma classe, de `from` até
 * `until` (inclusive; `null` = vigente). O Relatório Dominical mostra quem estava no cargo NAQUELE dia (ADR 0025, item 3):
 * trocar alguém é encerrar um mandato e abrir outro, nunca reescrever.
 */
export class Term {
  #until: CalendarDate | null;

  private constructor(
    readonly id: TermId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly role: TermRole,
    readonly memberId: MemberRef,
    readonly classId: ClassId | null,
    readonly from: CalendarDate,
    until: CalendarDate | null,
    readonly version: number,
  ) {
    this.#until = until;
  }

  static create(input: {
    id: TermId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    role: TermRole;
    memberId: MemberRef;
    classId: ClassId | null;
    from: CalendarDate;
    until: CalendarDate | null;
  }): Term {
    if ((input.role === 'TEACHER') !== (input.classId !== null)) {
      throw new ValidationError(
        'classId',
        input.role === 'TEACHER'
          ? 'Escolha a classe do professor.'
          : 'Só professor tem classe.',
      );
    }
    if (input.until && input.until.value < input.from.value) {
      throw new ValidationError(
        'until',
        'O fim do mandato não pode ser antes do início.',
      );
    }
    return new Term(
      input.id,
      input.organizationId,
      input.congregationId,
      input.role,
      input.memberId,
      input.classId,
      input.from,
      input.until,
      0,
    );
  }

  static restore(input: {
    id: TermId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    role: TermRole;
    memberId: MemberRef;
    classId: ClassId | null;
    from: CalendarDate;
    until: CalendarDate | null;
    version: number;
  }): Term {
    return new Term(
      input.id,
      input.organizationId,
      input.congregationId,
      input.role,
      input.memberId,
      input.classId,
      input.from,
      input.until,
      input.version,
    );
  }

  get until(): CalendarDate | null {
    return this.#until;
  }

  /** Vigente naquele dia? */
  activeOn(date: CalendarDate): boolean {
    return (
      this.from.value <= date.value &&
      (this.#until === null || this.#until.value >= date.value)
    );
  }

  /** Encerra: `on` é o último dia no cargo. */
  end(on: CalendarDate): void {
    if (this.#until !== null) {
      throw new ValidationError('until', 'Este mandato já foi encerrado.');
    }
    if (on.value < this.from.value) {
      throw new ValidationError(
        'until',
        'O fim do mandato não pode ser antes do início.',
      );
    }
    this.#until = on;
  }

  /**
   * Os dois não podem valer ao mesmo tempo: o mesmo cargo na mesma congregação, ou o mesmo professor na mesma classe
   * (uma classe pode ter vários professores; um superintendente por posição).
   */
  conflictsWith(other: Term): boolean {
    if (other.id === this.id) return false;
    if (
      other.congregationId !== this.congregationId ||
      other.role !== this.role
    ) {
      return false;
    }
    if (
      this.role === 'TEACHER' &&
      (other.classId !== this.classId || other.memberId !== this.memberId)
    ) {
      return false;
    }
    const endsBefore = (a: Term, b: Term) =>
      a.until !== null && a.until.value < b.from.value;
    return !endsBefore(this, other) && !endsBefore(other, this);
  }
}
