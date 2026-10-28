import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import {
  collapseWhitespace,
  optionalText,
} from '../../../shared/domain/text.js';
import { NotAnOccurrenceError } from './errors.js';
import type { EventId } from './ids.js';
import type { LocalDateTime } from './local-date-time.js';
import { isOccurrenceDate } from './occurrences.js';

/** Para os filtros e relatórios agruparem (ADR 0024, item 5). */
export const EVENT_CATEGORIES = [
  'WORSHIP',
  'MEETING',
  'REHEARSAL',
  'CONFERENCE',
  'CELEBRATION',
  'SUNDAY_SCHOOL',
  'OTHER',
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** AGE-05: previsto, confirmado, adiado, cancelado ou realizado. */
export const EVENT_STATUSES = [
  'PLANNED',
  'CONFIRMED',
  'POSTPONED',
  'CANCELLED',
  'DONE',
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const RECURRENCE_FREQUENCIES = ['WEEKLY', 'MONTHLY', 'YEARLY'] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

/** A regra de repetição (AGE-02). `until` nulo = sem fim. */
export interface Recurrence {
  frequency: RecurrenceFrequency;
  until: CalendarDate | null;
}

/** Uma ocorrência que foge da regra: outro horário, outro local ou outra situação ("cancelar só esta"). */
export interface OccurrenceOverride {
  start: LocalDateTime;
  end: LocalDateTime;
  location: string | null;
  status: EventStatus;
}

export interface EventDetails {
  title: string;
  description: string | null;
  location: string | null;
  responsible: string | null;
  department: string | null;
  category: EventCategory;
  isPublic: boolean;
  status: EventStatus;
  start: LocalDateTime;
  end: LocalDateTime;
  recurrence: Recurrence | null;
}

/** Um evento não passa de 31 dias (um congresso cabe; um "evento" de meses é erro de digitação). */
const MAX_DURATION_MINUTES = 31 * 24 * 60;

function text(
  value: string | null,
  field: string,
  max: number,
  label: string,
): string | null {
  const clean = optionalText(value);
  if (clean !== null && clean.length > max) {
    throw new ValidationError(
      field,
      `${label} pode ter no máximo ${max} caracteres.`,
    );
  }
  return clean;
}

function checkTimes(start: LocalDateTime, end: LocalDateTime, field: string) {
  if (!start.isBefore(end)) {
    throw new ValidationError(field, 'O fim deve ser depois do início.');
  }
  if (end.toMinutes() - start.toMinutes() > MAX_DURATION_MINUTES) {
    throw new ValidationError(field, 'Um evento dura no máximo 31 dias.');
  }
}

/** Confere e limpa os dados do evento: o domínio nunca guarda um evento inválido. */
function validated(details: EventDetails): EventDetails {
  const title = collapseWhitespace(details.title);
  if (title.length < 2 || title.length > 120) {
    throw new ValidationError(
      'title',
      'O título deve ter de 2 a 120 caracteres.',
    );
  }
  checkTimes(details.start, details.end, 'end');
  if (
    details.recurrence?.until &&
    details.recurrence.until.value < details.start.date
  ) {
    throw new ValidationError(
      'recurrence',
      'A repetição não pode terminar antes do primeiro dia do evento.',
    );
  }
  return {
    ...details,
    title,
    description: text(details.description, 'description', 2000, 'A descrição'),
    location: text(details.location, 'location', 120, 'O local'),
    responsible: text(details.responsible, 'responsible', 120, 'O responsável'),
    department: text(details.department, 'department', 80, 'O departamento'),
  };
}

/**
 * Evento da agenda (ADR 0024). Um evento repetido guarda a regra e as exceções por ocorrência; as ocorrências são
 * calculadas na leitura (`occurrencesBetween`). `version` é o contador do travamento otimista, mantido pelo repositório.
 */
export class CalendarEvent {
  #details: EventDetails;
  #congregationId: CongregationId;
  readonly #overrides: Map<string, OccurrenceOverride>;

  private constructor(
    readonly id: EventId,
    readonly organizationId: OrganizationId,
    congregationId: CongregationId,
    details: EventDetails,
    overrides: ReadonlyMap<string, OccurrenceOverride>,
    readonly version: number,
  ) {
    this.#congregationId = congregationId;
    this.#details = details;
    this.#overrides = new Map(overrides);
  }

  static create(input: {
    id: EventId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    details: EventDetails;
  }): CalendarEvent {
    return new CalendarEvent(
      input.id,
      input.organizationId,
      input.congregationId,
      validated(input.details),
      new Map(),
      0,
    );
  }

  static restore(input: {
    id: EventId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    details: EventDetails;
    overrides: ReadonlyMap<string, OccurrenceOverride>;
    version: number;
  }): CalendarEvent {
    return new CalendarEvent(
      input.id,
      input.organizationId,
      input.congregationId,
      input.details,
      input.overrides,
      input.version,
    );
  }

  get congregationId(): CongregationId {
    return this.#congregationId;
  }

  get details(): Readonly<EventDetails> {
    return this.#details;
  }

  /** As exceções, pela data ORIGINAL da ocorrência ("AAAA-MM-DD"). */
  get overrides(): ReadonlyMap<string, OccurrenceOverride> {
    return this.#overrides;
  }

  /**
   * Altera o evento (ou a série inteira). Mudar o início ou a regra de um evento repetido descarta as exceções: elas eram
   * de datas que podem não existir mais (ADR 0024, item 3).
   */
  edit(details: EventDetails, congregationId: CongregationId): void {
    const next = validated(details);
    const before = this.#details;
    const scheduleChanged =
      next.start.value !== before.start.value ||
      next.recurrence?.frequency !== before.recurrence?.frequency ||
      next.recurrence?.until?.value !== before.recurrence?.until?.value;
    if (scheduleChanged) this.#overrides.clear();
    this.#details = next;
    this.#congregationId = congregationId;
  }

  /** Muda só uma ocorrência de um evento repetido (outro horário, local ou situação). */
  changeOccurrence(date: string, override: OccurrenceOverride): void {
    if (!isOccurrenceDate(this.#details, date))
      throw new NotAnOccurrenceError();
    checkTimes(override.start, override.end, 'end');
    this.#overrides.set(date, {
      ...override,
      location: text(override.location, 'location', 120, 'O local'),
    });
  }

  /** Desfaz a exceção: a ocorrência volta a seguir a regra. */
  restoreOccurrence(date: string): void {
    if (!this.#overrides.delete(date)) throw new NotAnOccurrenceError();
  }
}
