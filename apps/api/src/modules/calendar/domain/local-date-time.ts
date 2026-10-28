import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';

const FORMAT = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;
const MINUTE_MS = 60_000;

/**
 * Data e hora "de parede", sem fuso (ADR 0024): o culto das 19h30 é às 19h30 no relógio da igreja. Formato
 * "AAAA-MM-DDThh:mm"; como texto, a ordem alfabética já é a cronológica. As contas de minutos usam UTC só como régua
 * (sem horário de verão, nada escorrega).
 */
export class LocalDateTime {
  private constructor(readonly value: string) {}

  static parse(raw: string, field: string): LocalDateTime {
    const match = FORMAT.exec(raw);
    if (!match) {
      throw new ValidationError(
        field,
        'Use data e hora no formato AAAA-MM-DDThh:mm.',
      );
    }
    CalendarDate.parse(match[1]!, field);
    if (Number(match[2]) > 23 || Number(match[3]) > 59) {
      throw new ValidationError(field, 'A hora informada não é válida.');
    }
    return new LocalDateTime(raw);
  }

  /** Reconstrói a partir do banco (`timestamp` sem fuso, lido como se fosse UTC). */
  static fromStored(stored: Date): LocalDateTime {
    return new LocalDateTime(stored.toISOString().slice(0, 16));
  }

  static fromMinutes(minutes: number): LocalDateTime {
    return new LocalDateTime(
      new Date(minutes * MINUTE_MS).toISOString().slice(0, 16),
    );
  }

  /** "AAAA-MM-DD". */
  get date(): string {
    return this.value.slice(0, 10);
  }

  /** "hh:mm". */
  get time(): string {
    return this.value.slice(11);
  }

  toMinutes(): number {
    return Date.parse(`${this.value}:00.000Z`) / MINUTE_MS;
  }

  /** O mesmo horário em outro dia. */
  onDate(date: string): LocalDateTime {
    return new LocalDateTime(`${date}T${this.time}`);
  }

  isBefore(other: LocalDateTime): boolean {
    return this.value < other.value;
  }

  toStored(): Date {
    return new Date(`${this.value}:00.000Z`);
  }
}
