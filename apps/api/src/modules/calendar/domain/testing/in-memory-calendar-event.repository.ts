import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type { OrganizationId } from '../../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../../shared/domain/text.js';
import { CalendarEvent } from '../calendar-event.js';
import type {
  CalendarEventRepository,
  EventRangeCriteria,
} from '../calendar-event.repository.js';
import { EventNotFoundError } from '../errors.js';
import type { EventId } from '../ids.js';

/** Cópia independente: alterar o que se leu não muda o guardado sem `save` (como o banco). */
const copyOf = (event: CalendarEvent, version: number) =>
  CalendarEvent.restore({
    id: event.id,
    organizationId: event.organizationId,
    congregationId: event.congregationId,
    details: { ...event.details },
    overrides: new Map(event.overrides),
    version,
  });

export class InMemoryCalendarEventRepository implements CalendarEventRepository {
  readonly #store = new Map<string, CalendarEvent>();

  add(event: CalendarEvent): Promise<void> {
    this.#store.set(event.id, copyOf(event, 0));
    return Promise.resolve();
  }

  save(event: CalendarEvent): Promise<void> {
    const current = this.#store.get(event.id);
    if (!current || current.organizationId !== event.organizationId) {
      return Promise.reject(new EventNotFoundError());
    }
    if (current.version !== event.version) {
      return Promise.reject(new ConcurrencyConflictError());
    }
    this.#store.set(event.id, copyOf(event, event.version + 1));
    return Promise.resolve();
  }

  remove(organizationId: OrganizationId, id: EventId): Promise<void> {
    const current = this.#store.get(id);
    if (current?.organizationId === organizationId) this.#store.delete(id);
    return Promise.resolve();
  }

  findById(
    organizationId: OrganizationId,
    id: EventId,
  ): Promise<CalendarEvent | null> {
    const current = this.#store.get(id);
    return Promise.resolve(
      current?.organizationId === organizationId
        ? copyOf(current, current.version)
        : null,
    );
  }

  findInRange(
    organizationId: OrganizationId,
    criteria: EventRangeCriteria,
  ): Promise<CalendarEvent[]> {
    const allowed = criteria.congregationIds;
    const found = [...this.#store.values()].filter((event) => {
      const d = event.details;
      if (event.organizationId !== organizationId) return false;
      if (allowed !== null && !allowed.includes(event.congregationId))
        return false;
      if (criteria.category !== null && d.category !== criteria.category)
        return false;
      if (
        criteria.department !== null &&
        (d.department === null ||
          comparisonKey(d.department) !== comparisonKey(criteria.department))
      ) {
        return false;
      }
      if (d.start.date > criteria.to) return false;
      if (d.recurrence === null) return d.end.date >= criteria.from;
      return (
        d.recurrence.until === null || d.recurrence.until.value >= criteria.from
      );
    });
    return Promise.resolve(
      found
        .sort((a, b) =>
          a.details.start.value.localeCompare(b.details.start.value),
        )
        .map((event) => copyOf(event, event.version)),
    );
  }
}
