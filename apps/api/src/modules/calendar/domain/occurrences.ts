import { comparisonKey } from '../../../shared/domain/text.js';
import type {
  EventDetails,
  EventStatus,
  OccurrenceOverride,
} from './calendar-event.js';
import { LocalDateTime } from './local-date-time.js';

/**
 * Funções puras da agenda (ADR 0024): expandir a repetição em ocorrências e achar conflitos de local. Nada aqui lê banco
 * nem relógio; tudo é testável com dados na mão.
 */

/** Uma ocorrência calculada. `date` é a data ORIGINAL (a chave da exceção), mesmo se a exceção mudou o dia. */
export interface Occurrence {
  date: string;
  start: LocalDateTime;
  end: LocalDateTime;
  location: string | null;
  status: EventStatus;
  overridden: boolean;
}

const DAY_MS = 86_400_000;

function utc(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** A n-ésima data da regra a partir do primeiro dia; `null` quando o mês não tem aquele dia (31 de abril, 29 de fevereiro). */
function nthDate(
  first: string,
  frequency: NonNullable<EventDetails['recurrence']>['frequency'],
  n: number,
): string | null {
  const base = utc(first);
  if (frequency === 'WEEKLY')
    return iso(new Date(base.getTime() + n * 7 * DAY_MS));
  const day = base.getUTCDate();
  const year = base.getUTCFullYear() + (frequency === 'YEARLY' ? n : 0);
  const month = base.getUTCMonth() + (frequency === 'MONTHLY' ? n : 0);
  const candidate = new Date(Date.UTC(year, month, day));
  return candidate.getUTCDate() === day ? iso(candidate) : null;
}

/** A data é uma das ocorrências da regra (dentro do começo e do "até")? */
export function isOccurrenceDate(details: EventDetails, date: string): boolean {
  const recurrence = details.recurrence;
  if (!recurrence) return false;
  const first = details.start.date;
  if (date < first) return false;
  if (recurrence.until && date > recurrence.until.value) return false;
  const [a, b] = [utc(first), utc(date)];
  switch (recurrence.frequency) {
    case 'WEEKLY':
      return ((b.getTime() - a.getTime()) / DAY_MS) % 7 === 0;
    case 'MONTHLY':
      return b.getUTCDate() === a.getUTCDate();
    case 'YEARLY':
      return (
        b.getUTCDate() === a.getUTCDate() && b.getUTCMonth() === a.getUTCMonth()
      );
  }
}

/** Sobrepõe o período [from 00:00, to 24:00)? */
function touches(
  start: LocalDateTime,
  end: LocalDateTime,
  from: string,
  to: string,
) {
  return start.date <= to && end.value > `${from}T00:00`;
}

/**
 * As ocorrências do evento que tocam o período (dias "AAAA-MM-DD", inclusive), em ordem de início. Um evento único tem
 * uma ocorrência; um repetido, uma por data da regra, com as exceções aplicadas.
 */
export function occurrencesBetween(
  details: EventDetails,
  overrides: ReadonlyMap<string, OccurrenceOverride>,
  from: string,
  to: string,
): Occurrence[] {
  const duration = details.end.toMinutes() - details.start.toMinutes();
  const base = (date: string): Occurrence => {
    const start = details.start.onDate(date);
    const override = overrides.get(date);
    if (override) return { date, ...override, overridden: true };
    return {
      date,
      start,
      end: LocalDateTime.fromMinutes(start.toMinutes() + duration),
      location: details.location,
      status: details.status,
      overridden: false,
    };
  };

  const recurrence = details.recurrence;
  if (!recurrence) {
    const single = base(details.start.date);
    return touches(single.start, single.end, from, to) ? [single] : [];
  }

  // Vai até o fim do período (ou do "até") e também até a última exceção: uma ocorrência remarcada para dentro do período
  // pode ter a data original fora dele.
  const lastOverride = [...overrides.keys()].sort().at(-1) ?? from;
  let limit = to > lastOverride ? to : lastOverride;
  if (recurrence.until && recurrence.until.value < limit)
    limit = recurrence.until.value;

  const found: Occurrence[] = [];
  for (let n = 0; ; n++) {
    const date = nthDate(details.start.date, recurrence.frequency, n);
    if (date === null) continue;
    if (date > limit) break;
    const occurrence = base(date);
    if (touches(occurrence.start, occurrence.end, from, to))
      found.push(occurrence);
  }
  return found.sort((a, b) => a.start.value.localeCompare(b.start.value));
}

/** Cancelado e adiado não ocupam o local naquele horário. */
const occupies = (status: EventStatus) =>
  status !== 'CANCELLED' && status !== 'POSTPONED';

/** As duas ocorrências disputam o mesmo local no mesmo horário? (Mesmo local = mesmo texto, sem caixa nem acentos.) */
export function clashes(a: Occurrence, b: Occurrence): boolean {
  if (a.location === null || b.location === null) return false;
  if (!occupies(a.status) || !occupies(b.status)) return false;
  return (
    comparisonKey(a.location) === comparisonKey(b.location) &&
    a.start.isBefore(b.end) &&
    b.start.isBefore(a.end)
  );
}
