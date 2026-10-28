import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import type {
  EventDetails,
  OccurrenceOverride,
} from '../domain/calendar-event.js';
import type {
  EventCategory,
  EventStatus,
  RecurrenceFrequency,
} from '../domain/calendar-event.js';
import { LocalDateTime } from '../domain/local-date-time.js';

/** Os dados de um evento como chegam (só formato conferido). Data e hora "AAAA-MM-DDThh:mm". */
export interface EventInput {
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
  recurrence: { frequency: RecurrenceFrequency; until: string | null } | null;
}

export interface OccurrenceInput {
  start: string;
  end: string;
  location: string | null;
  status: EventStatus;
}

/** O pedido (só formato, já conferido pelo contrato) vira os tipos do domínio, que fazem as regras. */
export function toDetails(request: EventInput): EventDetails {
  return {
    title: request.title,
    description: request.description,
    location: request.location,
    responsible: request.responsible,
    department: request.department,
    category: request.category,
    isPublic: request.isPublic,
    status: request.status,
    start: LocalDateTime.parse(request.start, 'start'),
    end: LocalDateTime.parse(request.end, 'end'),
    recurrence: request.recurrence
      ? {
          frequency: request.recurrence.frequency,
          until: request.recurrence.until
            ? CalendarDate.parse(request.recurrence.until, 'recurrence')
            : null,
        }
      : null,
  };
}

export function toOverride(request: OccurrenceInput): OccurrenceOverride {
  return {
    start: LocalDateTime.parse(request.start, 'start'),
    end: LocalDateTime.parse(request.end, 'end'),
    location: request.location,
    status: request.status,
  };
}
