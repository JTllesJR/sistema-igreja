import type { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../platform/database/prisma.service.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ConcurrencyConflictError } from '../../../shared/domain/concurrency-conflict.error.js';
import {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { comparisonKey } from '../../../shared/domain/text.js';
import {
  CalendarEvent,
  type OccurrenceOverride,
} from '../domain/calendar-event.js';
import type {
  CalendarEventRepository,
  EventRangeCriteria,
} from '../domain/calendar-event.repository.js';
import { EventNotFoundError } from '../domain/errors.js';
import { EventId } from '../domain/ids.js';
import { LocalDateTime } from '../domain/local-date-time.js';

const withOverrides = { overrides: true } as const;
type EventRow = Prisma.CalendarEventGetPayload<{
  include: typeof withOverrides;
}>;

/** Os dados do evento como colunas (sem id, igreja nem versão). */
function columns(event: CalendarEvent) {
  const d = event.details;
  return {
    congregationId: event.congregationId,
    title: d.title,
    description: d.description,
    location: d.location,
    responsible: d.responsible,
    department: d.department,
    departmentKey: d.department === null ? null : comparisonKey(d.department),
    category: d.category,
    isPublic: d.isPublic,
    status: d.status,
    startsAt: d.start.toStored(),
    endsAt: d.end.toStored(),
    recurrenceFrequency: d.recurrence?.frequency ?? null,
    recurrenceUntil: d.recurrence?.until?.toDate() ?? null,
  };
}

function overrideRows(event: CalendarEvent) {
  return [...event.overrides.entries()].map(([date, o]) => ({
    organizationId: event.organizationId,
    eventId: event.id,
    occurrenceDate: CalendarDate.parse(date, 'date').toDate(),
    startsAt: o.start.toStored(),
    endsAt: o.end.toStored(),
    location: o.location,
    status: o.status,
  }));
}

function toDomain(row: EventRow): CalendarEvent {
  const overrides = new Map<string, OccurrenceOverride>(
    row.overrides.map((o) => [
      CalendarDate.fromStoredDate(o.occurrenceDate).value,
      {
        start: LocalDateTime.fromStored(o.startsAt),
        end: LocalDateTime.fromStored(o.endsAt),
        location: o.location,
        status: o.status,
      },
    ]),
  );
  return CalendarEvent.restore({
    id: EventId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    congregationId: CongregationId.of(row.congregationId),
    details: {
      title: row.title,
      description: row.description,
      location: row.location,
      responsible: row.responsible,
      department: row.department,
      category: row.category,
      isPublic: row.isPublic,
      status: row.status,
      start: LocalDateTime.fromStored(row.startsAt),
      end: LocalDateTime.fromStored(row.endsAt),
      recurrence: row.recurrenceFrequency
        ? {
            frequency: row.recurrenceFrequency,
            until: row.recurrenceUntil
              ? CalendarDate.fromStoredDate(row.recurrenceUntil)
              : null,
          }
        : null,
    },
    overrides,
    version: row.version,
  });
}

/** Repositório da agenda no PostgreSQL. O contrato é o mesmo do fake (`calendar-event-repository.contract.ts`). */
export class PrismaCalendarEventRepository implements CalendarEventRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(event: CalendarEvent): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.calendarEvent.create({
        data: {
          id: event.id,
          organizationId: event.organizationId,
          ...columns(event),
          version: 0,
        },
      });
      await tx.calendarEventOverride.createMany({ data: overrideRows(event) });
    });
  }

  async save(event: CalendarEvent): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.calendarEvent.updateMany({
        where: {
          id: event.id,
          organizationId: event.organizationId,
          version: event.version,
        },
        data: { ...columns(event), version: { increment: 1 } },
      });
      if (updated.count === 0) {
        const exists = await tx.calendarEvent.findFirst({
          where: { id: event.id, organizationId: event.organizationId },
          select: { id: true },
        });
        throw exists
          ? new ConcurrencyConflictError()
          : new EventNotFoundError();
      }
      // As exceções são poucas por evento: regravar todas é mais simples (e tão correto) que calcular a diferença.
      await tx.calendarEventOverride.deleteMany({
        where: { eventId: event.id },
      });
      await tx.calendarEventOverride.createMany({ data: overrideRows(event) });
    });
  }

  async remove(organizationId: OrganizationId, id: EventId): Promise<void> {
    // As exceções saem junto (ON DELETE CASCADE).
    await this.prisma.calendarEvent.deleteMany({
      where: { id, organizationId },
    });
  }

  async findById(
    organizationId: OrganizationId,
    id: EventId,
  ): Promise<CalendarEvent | null> {
    const row = await this.prisma.calendarEvent.findFirst({
      where: { id, organizationId },
      include: withOverrides,
    });
    return row ? toDomain(row) : null;
  }

  async findInRange(
    organizationId: OrganizationId,
    criteria: EventRangeCriteria,
  ): Promise<CalendarEvent[]> {
    if (criteria.congregationIds?.length === 0) return [];
    const from = CalendarDate.parse(criteria.from, 'from').toDate();
    // Começa até o fim do último dia do período.
    const endOfTo = new Date(`${criteria.to}T23:59:59.999Z`);
    const rows = await this.prisma.calendarEvent.findMany({
      where: {
        organizationId,
        ...(criteria.congregationIds
          ? { congregationId: { in: [...criteria.congregationIds] } }
          : {}),
        ...(criteria.category ? { category: criteria.category } : {}),
        ...(criteria.department
          ? { departmentKey: comparisonKey(criteria.department) }
          : {}),
        startsAt: { lte: endOfTo },
        OR: [
          // Único: termina no período ou depois do começo dele.
          { recurrenceFrequency: null, endsAt: { gte: from } },
          // Repetido: sem fim, ou o "até" não é antes do começo do período.
          {
            recurrenceFrequency: { not: null },
            OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: from } }],
          },
        ],
      },
      include: withOverrides,
      orderBy: { startsAt: 'asc' },
    });
    return rows.map(toDomain);
  }
}
