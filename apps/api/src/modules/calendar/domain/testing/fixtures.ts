import { CalendarDate } from '../../../../shared/domain/calendar-date.js';
import {
  CongregationId,
  OrganizationId,
} from '../../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../../shared/testing/uuid-for.js';
import { CalendarEvent, type EventDetails } from '../calendar-event.js';
import { EventId } from '../ids.js';
import { LocalDateTime } from '../local-date-time.js';

export const orgId = (n = 1): OrganizationId => OrganizationId.of(uuidFor(n));
export const congId = (n: number): CongregationId =>
  CongregationId.of(uuidFor(1000 + n));
export const eventId = (n = 1): EventId => EventId.of(uuidFor(5000 + n));

export const at = (value: string): LocalDateTime =>
  LocalDateTime.parse(value, 'start');
export const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'until');

export const details = (
  overrides: Partial<EventDetails> = {},
): EventDetails => ({
  title: 'Culto de domingo',
  description: null,
  location: 'Templo',
  responsible: 'Pr. João',
  department: 'Louvor',
  category: 'WORSHIP',
  isPublic: true,
  status: 'CONFIRMED',
  start: at('2026-10-04T19:00'),
  end: at('2026-10-04T21:00'),
  recurrence: null,
  ...overrides,
});

/**
 * Um evento novo. `organization` e `congregation` escolhem onde ele nasce (as do seed do banco: igreja 1 tem as
 * congregações 1 a 3; igreja 2, a 10).
 */
export const anEvent = (
  n: number,
  overrides: Partial<EventDetails> = {},
  where: { organization?: number; congregation?: number } = {},
): CalendarEvent =>
  CalendarEvent.create({
    id: eventId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    details: details(overrides),
  });
