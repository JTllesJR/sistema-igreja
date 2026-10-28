import {
  calendarEventSchema,
  occurrenceListSchema,
  type CalendarEventView,
  type ConflictCheckRequest,
  type EventRequest,
  type Occurrence,
  type OccurrenceChangeRequest,
  type OccurrencesQuery,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';
import { toQueryString } from '../members/api';

export interface CalendarApi {
  occurrences(query: OccurrencesQuery): Promise<Occurrence[]>;
  event(id: string): Promise<CalendarEventView>;
  create(request: EventRequest): Promise<CalendarEventView>;
  update(id: string, request: EventRequest): Promise<CalendarEventView>;
  remove(id: string): Promise<void>;
  /** `date` é a data ORIGINAL da ocorrência. */
  changeOccurrence(
    id: string,
    date: string,
    request: OccurrenceChangeRequest,
  ): Promise<CalendarEventView>;
  restoreOccurrence(id: string, date: string): Promise<CalendarEventView>;
  conflicts(request: ConflictCheckRequest): Promise<Occurrence[]>;
}

export function createCalendarApi(api: AuthorizedApi): CalendarApi {
  const event = (id: string, suffix = '') =>
    `/calendar/events/${encodeURIComponent(id)}${suffix}`;
  const occurrence = (id: string, date: string) =>
    event(id, `/occurrences/${encodeURIComponent(date)}`);

  return {
    occurrences: (query) =>
      api.request(
        `/calendar/occurrences${toQueryString(query)}`,
        { method: 'GET' },
        occurrenceListSchema,
      ),
    event: (id) =>
      api.request(event(id), { method: 'GET' }, calendarEventSchema),
    create: (request) =>
      api.request(
        '/calendar/events',
        { method: 'POST', body: request },
        calendarEventSchema,
      ),
    update: (id, request) =>
      api.request(
        event(id),
        { method: 'PUT', body: request },
        calendarEventSchema,
      ),
    remove: (id) => api.request<void>(event(id), { method: 'DELETE' }, null),
    changeOccurrence: (id, date, request) =>
      api.request(
        occurrence(id, date),
        { method: 'PUT', body: request },
        calendarEventSchema,
      ),
    restoreOccurrence: (id, date) =>
      api.request(
        occurrence(id, date),
        { method: 'DELETE' },
        calendarEventSchema,
      ),
    conflicts: (request) =>
      api.request(
        '/calendar/conflicts',
        { method: 'POST', body: request },
        occurrenceListSchema,
      ),
  };
}
