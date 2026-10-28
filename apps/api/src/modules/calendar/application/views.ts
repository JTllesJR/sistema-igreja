import type { CalendarEvent } from '../domain/calendar-event.js';
import type {
  EventCategory,
  EventStatus,
  RecurrenceFrequency,
} from '../domain/calendar-event.js';
import type { Occurrence } from '../domain/occurrences.js';

interface EventFields {
  congregationId: string;
  title: string;
  description: string | null;
  location: string | null;
  responsible: string | null;
  department: string | null;
  category: EventCategory;
  isPublic: boolean;
  status: EventStatus;
  start: string;
  end: string;
}

/** O evento para a tela de cadastro (com a regra e as exceções). */
export interface CalendarEventView extends EventFields {
  id: string;
  recurrence: { frequency: RecurrenceFrequency; until: string | null } | null;
  overrides: {
    date: string;
    start: string;
    end: string;
    location: string | null;
    status: EventStatus;
  }[];
  canEdit: boolean;
}

/** Uma ocorrência na agenda, já com a exceção aplicada. */
export interface OccurrenceView extends EventFields {
  eventId: string;
  date: string;
  recurring: boolean;
  overridden: boolean;
}

export function toEventView(
  event: CalendarEvent,
  canEdit: boolean,
): CalendarEventView {
  const d = event.details;
  return {
    id: event.id,
    congregationId: event.congregationId,
    title: d.title,
    description: d.description,
    location: d.location,
    responsible: d.responsible,
    department: d.department,
    category: d.category,
    isPublic: d.isPublic,
    status: d.status,
    start: d.start.value,
    end: d.end.value,
    recurrence: d.recurrence
      ? {
          frequency: d.recurrence.frequency,
          until: d.recurrence.until?.value ?? null,
        }
      : null,
    overrides: [...event.overrides.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, o]) => ({
        date,
        start: o.start.value,
        end: o.end.value,
        location: o.location,
        status: o.status,
      })),
    canEdit,
  };
}

export function toOccurrenceView(
  event: CalendarEvent,
  occurrence: Occurrence,
): OccurrenceView {
  const d = event.details;
  return {
    eventId: event.id,
    date: occurrence.date,
    congregationId: event.congregationId,
    title: d.title,
    description: d.description,
    location: occurrence.location,
    responsible: d.responsible,
    department: d.department,
    category: d.category,
    isPublic: d.isPublic,
    status: occurrence.status,
    start: occurrence.start.value,
    end: occurrence.end.value,
    recurring: d.recurrence !== null,
    overridden: occurrence.overridden,
  };
}
