import type {
  CalendarEventView,
  ConflictCheckRequest,
  CurrentUser,
  EventCategory,
  EventRequest,
  EventStatus,
  Occurrence,
  OccurrenceChangeRequest,
  RecurrenceFrequency,
} from '@igreja/contracts';
import { hasPermission } from '../auth/permissions';

export type FieldErrors = Record<string, string>;

export const CATEGORY_LABELS: Readonly<Record<EventCategory, string>> = {
  WORSHIP: 'Culto',
  MEETING: 'Reunião',
  REHEARSAL: 'Ensaio',
  CONFERENCE: 'Conferência',
  CELEBRATION: 'Celebração',
  SUNDAY_SCHOOL: 'Escola dominical',
  OTHER: 'Outro',
};

export const STATUS_LABELS: Readonly<Record<EventStatus, string>> = {
  PLANNED: 'Planejado',
  CONFIRMED: 'Confirmado',
  POSTPONED: 'Adiado',
  CANCELLED: 'Cancelado',
  DONE: 'Realizado',
};

export const STATUS_TONES = {
  PLANNED: 'neutral',
  CONFIRMED: 'info',
  POSTPONED: 'wait',
  CANCELLED: 'alert',
  DONE: 'done',
} as const satisfies Record<EventStatus, string>;

export const FREQUENCY_LABELS: Readonly<Record<RecurrenceFrequency, string>> = {
  WEEKLY: 'Toda semana',
  MONTHLY: 'Todo mês',
  YEARLY: 'Todo ano',
};

// --- Dias "AAAA-MM-DD" -------------------------------------------------------------------------------------------------
// Contas de calendário feitas em UTC só como régua (o mesmo da API, ADR 0024): sem fuso, um dia é sempre um dia.

const toUtc = (day: string) => new Date(`${day}T00:00:00Z`);
const fromUtc = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(day: string, days: number): string {
  const d = toUtc(day);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** 0 = domingo. */
export const weekdayOf = (day: string) => toUtc(day).getUTCDay();

export type CalendarView = 'week' | 'month' | 'year';

export interface Period {
  from: string;
  to: string;
  /** "4 a 10 de outubro de 2026", "outubro de 2026", "2026". */
  label: string;
}

const monthName = (day: string) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(
    toUtc(day),
  );

const lastDayOfMonth = (day: string) => {
  const d = toUtc(`${day.slice(0, 7)}-01`);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return fromUtc(d);
};

/** O período de cada visão que contém `anchor`. A semana começa no domingo, como no calendário da parede. */
export function periodFor(view: CalendarView, anchor: string): Period {
  if (view === 'year') {
    const year = anchor.slice(0, 4);
    return { from: `${year}-01-01`, to: `${year}-12-31`, label: year };
  }
  if (view === 'month') {
    const from = `${anchor.slice(0, 7)}-01`;
    return {
      from,
      to: lastDayOfMonth(from),
      label: `${monthName(from)} de ${from.slice(0, 4)}`,
    };
  }
  const from = addDays(anchor, -weekdayOf(anchor));
  const to = addDays(from, 6);
  const day = (d: string) => Number(d.slice(8, 10));
  const label =
    from.slice(0, 7) === to.slice(0, 7)
      ? `${day(from)} a ${day(to)} de ${monthName(to)} de ${to.slice(0, 4)}`
      : `${day(from)} de ${monthName(from)} a ${day(to)} de ${monthName(to)} de ${to.slice(0, 4)}`;
  return { from, to, label };
}

/** A âncora do período anterior (`-1`) ou do seguinte (`1`). Mês e ano andam a partir do dia 1: 31/01 + 1 mês não pula março. */
export function shiftAnchor(
  view: CalendarView,
  anchor: string,
  direction: -1 | 1,
): string {
  if (view === 'week') return addDays(anchor, 7 * direction);
  const d = toUtc(`${anchor.slice(0, 7)}-01`);
  if (view === 'month') d.setUTCMonth(d.getUTCMonth() + direction);
  else d.setUTCFullYear(d.getUTCFullYear() + direction);
  return fromUtc(d);
}

/** As semanas (domingo a sábado) que cobrem o mês inteiro: a grade da visão mensal, com dias do mês vizinho nas pontas. */
export function monthGrid(anchor: string): string[][] {
  const { from, to } = periodFor('month', anchor);
  const weeks: string[][] = [];
  for (
    let start = addDays(from, -weekdayOf(from));
    start <= to;
    start = addDays(start, 7)
  ) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}

/** "domingo, 4 de outubro". */
export const formatDayHeading = (day: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(toUtc(day));

/** "19:00" de "2026-10-04T19:00". */
export const timeOf = (localDateTime: string) => localDateTime.slice(11, 16);
export const dayOf = (localDateTime: string) => localDateTime.slice(0, 10);

/** "19:00 – 21:00"; se termina noutro dia, "04/10 08:00 – 06/10 18:00". */
export function formatTimeRange(start: string, end: string): string {
  if (dayOf(start) === dayOf(end)) return `${timeOf(start)} – ${timeOf(end)}`;
  const short = (ldt: string) =>
    `${ldt.slice(8, 10)}/${ldt.slice(5, 7)} ${timeOf(ldt)}`;
  return `${short(start)} – ${short(end)}`;
}

export interface DayGroup {
  day: string;
  items: Occurrence[];
}

/**
 * As ocorrências por dia de INÍCIO (a API já devolve em ordem de início), só os dias que têm alguma.
 * shortcut: evento de vários dias aparece só no dia em que começa; mostrar em cada dia se as conferências pedirem.
 */
export function groupByDay(occurrences: readonly Occurrence[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const occurrence of occurrences) {
    const day = dayOf(occurrence.start);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(occurrence);
    else groups.push({ day, items: [occurrence] });
  }
  return groups;
}

/** Pode cadastrar evento em ALGUMA congregação da lista? (O botão "Novo evento" e o atalho.) */
export const writableCongregations = <T extends { id: string }>(
  user: CurrentUser,
  congregations: readonly T[],
): T[] =>
  congregations.filter((c) => hasPermission(user, 'calendar:write', c.id));

// --- Formulário ---------------------------------------------------------------------------------------------------------

/** O evento como a pessoa o preenche: tudo texto; data e hora em campos separados, como os controles nativos. */
export interface EventForm {
  congregationId: string;
  title: string;
  description: string;
  location: string;
  responsible: string;
  department: string;
  category: EventCategory;
  isPublic: boolean;
  status: EventStatus;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  /** '' = não se repete. */
  frequency: RecurrenceFrequency | '';
  until: string;
}

export const emptyEventForm = (
  day: string,
  congregationId = '',
): EventForm => ({
  congregationId,
  title: '',
  description: '',
  location: '',
  responsible: '',
  department: '',
  category: 'WORSHIP',
  isPublic: true,
  status: 'PLANNED',
  startDate: day,
  startTime: '19:00',
  endDate: day,
  endTime: '21:00',
  frequency: '',
  until: '',
});

export function fromEvent(event: CalendarEventView): EventForm {
  return {
    congregationId: event.congregationId,
    title: event.title,
    description: event.description ?? '',
    location: event.location ?? '',
    responsible: event.responsible ?? '',
    department: event.department ?? '',
    category: event.category,
    isPublic: event.isPublic,
    status: event.status,
    startDate: dayOf(event.start),
    startTime: timeOf(event.start),
    endDate: dayOf(event.end),
    endTime: timeOf(event.end),
    frequency: event.recurrence?.frequency ?? '',
    until: event.recurrence?.until ?? '',
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/**
 * Confere cedo o que dá sem a API: obrigatórios, formatos e a ordem de início e fim. Duração máxima e o resto das regras
 * são do domínio, que responde 422 com a mensagem. As chaves são as de `errors[].path` da API (`start`, `recurrence.until`).
 */
export function validateEvent(form: EventForm): FieldErrors {
  const errors: FieldErrors = {};
  if (form.congregationId === '') {
    errors['congregationId'] = 'Escolha a congregação.';
  }
  if (form.title.trim().length < 2) errors['title'] = 'Informe o título.';
  if (!DAY.test(form.startDate) || !TIME.test(form.startTime)) {
    errors['start'] = 'Informe o dia e a hora do início.';
  }
  if (!DAY.test(form.endDate) || !TIME.test(form.endTime)) {
    errors['end'] = 'Informe o dia e a hora do fim.';
  } else if (
    !errors['start'] &&
    `${form.endDate}T${form.endTime}` <= `${form.startDate}T${form.startTime}`
  ) {
    errors['end'] = 'O fim deve ser depois do início.';
  }
  if (form.frequency !== '' && form.until !== '') {
    if (!DAY.test(form.until)) {
      errors['recurrence.until'] = 'Data inválida.';
    } else if (form.until < form.startDate) {
      errors['recurrence.until'] = 'Repetir até uma data depois do início.';
    }
  }
  return errors;
}

const optional = (text: string) => (text.trim() === '' ? null : text.trim());

const recurrenceOf = (form: EventForm) =>
  form.frequency === ''
    ? null
    : {
        frequency: form.frequency,
        until: form.until === '' ? null : form.until,
      };

/** Só chame depois de `validateEvent` sem erros. */
export function toEventRequest(form: EventForm): EventRequest {
  return {
    congregationId: form.congregationId,
    title: form.title.trim(),
    description: optional(form.description),
    location: optional(form.location),
    responsible: optional(form.responsible),
    department: optional(form.department),
    category: form.category,
    isPublic: form.isPublic,
    status: form.status,
    start: `${form.startDate}T${form.startTime}`,
    end: `${form.endDate}T${form.endTime}`,
    recurrence: recurrenceOf(form),
  };
}

export function toConflictRequest(
  form: EventForm,
  excludeEventId: string | null,
): ConflictCheckRequest {
  return {
    congregationId: form.congregationId,
    location: optional(form.location),
    start: `${form.startDate}T${form.startTime}`,
    end: `${form.endDate}T${form.endTime}`,
    recurrence: recurrenceOf(form),
    excludeEventId,
  };
}

/** Mudar só uma ocorrência: parte do que ela é hoje (com a exceção, se houver). */
export interface OccurrenceForm {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  location: string;
  status: EventStatus;
}

export const fromOccurrence = (o: {
  start: string;
  end: string;
  location: string | null;
  status: EventStatus;
}): OccurrenceForm => ({
  startDate: dayOf(o.start),
  startTime: timeOf(o.start),
  endDate: dayOf(o.end),
  endTime: timeOf(o.end),
  location: o.location ?? '',
  status: o.status,
});

export function toOccurrenceRequest(
  form: OccurrenceForm,
): OccurrenceChangeRequest {
  return {
    start: `${form.startDate}T${form.startTime}`,
    end: `${form.endDate}T${form.endTime}`,
    location: optional(form.location),
    status: form.status,
  };
}

const daysBetween = (from: string, to: string) =>
  Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);

/**
 * Como o evento fica na data ORIGINAL `date`: a exceção, se houver; senão o horário da regra levado para aquele dia (com
 * a mesma duração em dias). Não confere se `date` é mesmo uma ocorrência: quem decide é a API (422).
 */
export function occurrenceOn(
  event: CalendarEventView,
  date: string,
): {
  start: string;
  end: string;
  location: string | null;
  status: EventStatus;
  overridden: boolean;
} {
  const override = event.overrides.find((o) => o.date === date);
  if (override) return { ...override, overridden: true };
  const span = daysBetween(dayOf(event.start), dayOf(event.end));
  return {
    start: `${date}T${timeOf(event.start)}`,
    end: `${addDays(date, span)}T${timeOf(event.end)}`,
    location: event.location,
    status: event.status,
    overridden: false,
  };
}
