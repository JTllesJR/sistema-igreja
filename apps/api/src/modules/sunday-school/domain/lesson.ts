import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  ActorId,
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { collapseWhitespace } from '../../../shared/domain/text.js';
import { LessonClosedError } from './errors.js';
import type { ClassId, LessonId, StudentId } from './ids.js';

/** O teto de uma oferta de classe num domingo: R$ 1 milhão, em centavos (só barra digitação absurda). */
export const MAX_OFFERING_CENTS = 100_000_000;
const MAX_VISITORS = 9_999;

/** O lançamento de uma classe num domingo: quem veio (chamada por nome), quantos visitantes e a oferta. */
export interface ClassRecord {
  presentStudentIds: readonly StudentId[];
  visitors: number;
  offeringCents: number;
}

export type LessonStatus = 'OPEN' | 'CLOSED';

/**
 * O domingo da EBD de uma congregação (ADR 0025, item 4). Cada classe lança a chamada, os visitantes e a oferta; o
 * secretário FECHA o domingo e, fechado, nada muda. Reabrir pede a permissão própria e um motivo.
 *
 * Os presentes são contados da chamada (nunca digitados): "presentes nunca maior que matriculados" vale por construção,
 * porque só entra na chamada quem estava matriculado na classe naquela data.
 */
export class Lesson {
  readonly #records: Map<ClassId, ClassRecord>;
  #status: LessonStatus;
  #closedBy: ActorId | null;
  #closedAt: Date | null;
  #reopenReason: string | null;

  private constructor(
    readonly id: LessonId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly date: CalendarDate,
    records: Map<ClassId, ClassRecord>,
    status: LessonStatus,
    closedBy: ActorId | null,
    closedAt: Date | null,
    reopenReason: string | null,
    readonly version: number,
  ) {
    this.#records = records;
    this.#status = status;
    this.#closedBy = closedBy;
    this.#closedAt = closedAt;
    this.#reopenReason = reopenReason;
  }

  static open(input: {
    id: LessonId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    date: CalendarDate;
  }): Lesson {
    return new Lesson(
      input.id,
      input.organizationId,
      input.congregationId,
      input.date,
      new Map(),
      'OPEN',
      null,
      null,
      null,
      0,
    );
  }

  static restore(input: {
    id: LessonId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    date: CalendarDate;
    records: ReadonlyMap<ClassId, ClassRecord>;
    status: LessonStatus;
    closedBy: ActorId | null;
    closedAt: Date | null;
    reopenReason: string | null;
    version: number;
  }): Lesson {
    return new Lesson(
      input.id,
      input.organizationId,
      input.congregationId,
      input.date,
      new Map(input.records),
      input.status,
      input.closedBy,
      input.closedAt,
      input.reopenReason,
      input.version,
    );
  }

  get status(): LessonStatus {
    return this.#status;
  }
  get records(): ReadonlyMap<ClassId, ClassRecord> {
    return this.#records;
  }
  get closedBy(): ActorId | null {
    return this.#closedBy;
  }
  get closedAt(): Date | null {
    return this.#closedAt;
  }
  /** O motivo da última reabertura (fica, para quem conferir depois). */
  get reopenReason(): string | null {
    return this.#reopenReason;
  }

  /**
   * Lança (ou relança) uma classe. `enrolled`: quem estava matriculado nela NESTA data; só eles podem estar presentes.
   */
  record(
    classId: ClassId,
    record: ClassRecord,
    enrolled: ReadonlySet<StudentId>,
  ): void {
    if (this.#status === 'CLOSED') throw new LessonClosedError();
    const present = [...new Set(record.presentStudentIds)];
    if (present.some((id) => !enrolled.has(id))) {
      throw new ValidationError(
        'presentStudentIds',
        'Só quem está matriculado na classe nesta data pode estar presente.',
      );
    }
    if (
      !Number.isInteger(record.visitors) ||
      record.visitors < 0 ||
      record.visitors > MAX_VISITORS
    ) {
      throw new ValidationError(
        'visitors',
        'Informe o número de visitantes (zero ou mais).',
      );
    }
    if (
      !Number.isInteger(record.offeringCents) ||
      record.offeringCents < 0 ||
      record.offeringCents > MAX_OFFERING_CENTS
    ) {
      throw new ValidationError('offeringCents', 'Valor de oferta inválido.');
    }
    this.#records.set(classId, {
      presentStudentIds: present,
      visitors: record.visitors,
      offeringCents: record.offeringCents,
    });
  }

  /** Fecha o domingo. Precisa de pelo menos uma classe lançada (um domingo vazio não tem o que fechar). */
  close(by: ActorId, at: Date): void {
    if (this.#status === 'CLOSED') throw new LessonClosedError();
    if (this.#records.size === 0) {
      throw new ValidationError(
        'classes',
        'Lance pelo menos uma classe antes de fechar o domingo.',
      );
    }
    this.#status = 'CLOSED';
    this.#closedBy = by;
    this.#closedAt = at;
  }

  /** Reabre para corrigir; o motivo é obrigatório e fica guardado. */
  reopen(reason: string): void {
    if (this.#status !== 'CLOSED') {
      throw new ValidationError('reason', 'Este domingo não está fechado.');
    }
    const text = collapseWhitespace(reason);
    if (text.length < 3 || text.length > 300) {
      throw new ValidationError(
        'reason',
        'Diga em poucas palavras por que reabrir (de 3 a 300 caracteres).',
      );
    }
    this.#status = 'OPEN';
    this.#closedBy = null;
    this.#closedAt = null;
    this.#reopenReason = text;
  }
}

/** Os números de uma classe num domingo, como o Relatório Dominical lê (total = presentes + visitantes). */
export interface ClassNumbers {
  enrolled: number;
  present: number;
  absent: number;
  visitors: number;
  total: number;
  offeringCents: number;
}

export function classNumbers(
  record: ClassRecord | undefined,
  enrolled: number,
): ClassNumbers {
  const present = record?.presentStudentIds.length ?? 0;
  const visitors = record?.visitors ?? 0;
  return {
    enrolled,
    present,
    absent: enrolled - present,
    visitors,
    total: present + visitors,
    offeringCents: record?.offeringCents ?? 0,
  };
}

/** Soma de várias classes (a linha "Total" do relatório). */
export function sumNumbers(rows: readonly ClassNumbers[]): ClassNumbers {
  return rows.reduce(
    (sum, r) => ({
      enrolled: sum.enrolled + r.enrolled,
      present: sum.present + r.present,
      absent: sum.absent + r.absent,
      visitors: sum.visitors + r.visitors,
      total: sum.total + r.total,
      offeringCents: sum.offeringCents + r.offeringCents,
    }),
    {
      enrolled: 0,
      present: 0,
      absent: 0,
      visitors: 0,
      total: 0,
      offeringCents: 0,
    },
  );
}
