import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import { CalendarEvent, type EventCategory } from '../domain/calendar-event.js';
import type { CalendarEventRepository } from '../domain/calendar-event.repository.js';
import {
  CalendarAccessDeniedError,
  CongregationUnavailableError,
  EventNotFoundError,
} from '../domain/errors.js';
import { EventId } from '../domain/ids.js';
import { clashes, occurrencesBetween } from '../domain/occurrences.js';
import type { CalendarAccess } from './calendar-access.js';
import type { CongregationDirectory } from './congregation-directory.js';
import {
  type EventInput,
  type OccurrenceInput,
  toDetails,
  toOverride,
} from './inputs.js';
import {
  type CalendarEventView,
  type OccurrenceView,
  toEventView,
  toOccurrenceView,
} from './views.js';

/** O relatório anual cabe (um ano e uns dias); mais que isso é pedido errado. */
const MAX_RANGE_DAYS = 400;
/** Para um evento repetido, o conflito olha só os próximos 12 meses (ADR 0024, item 4). */
const CONFLICT_HORIZON_DAYS = 366;
const DAY_MS = 86_400_000;

const daysBetween = (from: string, to: string) =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
const plusDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/** Evento que o usuário pode ver; senão, "não existe" (igual a inexistente: não revela o que há fora do escopo). */
async function loadVisible(
  repository: CalendarEventRepository,
  context: RequestContext,
  access: CalendarAccess,
  id: string,
): Promise<CalendarEvent> {
  const event = await repository.findById(
    context.organizationId,
    EventId.of(id),
  );
  if (!event || !access.canRead(event.congregationId)) {
    throw new EventNotFoundError();
  }
  return event;
}

/** Evento que o usuário pode alterar. */
async function loadWritable(
  repository: CalendarEventRepository,
  context: RequestContext,
  access: CalendarAccess,
  id: string,
): Promise<CalendarEvent> {
  const event = await loadVisible(repository, context, access, id);
  if (!access.canWrite(event.congregationId)) {
    throw new CalendarAccessDeniedError();
  }
  return event;
}

/** A congregação existe, está ativa e o usuário pode escrever nela. */
async function writableCongregation(
  directory: CongregationDirectory,
  context: RequestContext,
  access: CalendarAccess,
  raw: string,
): Promise<CongregationId> {
  const congregationId = CongregationId.of(raw);
  if (!access.canWrite(congregationId)) throw new CalendarAccessDeniedError();
  const status = await directory.statusOf(
    context.organizationId,
    congregationId,
  );
  if (status !== 'ACTIVE') throw new CongregationUnavailableError();
  return congregationId;
}

export interface OccurrencesQuery {
  from: string;
  to: string;
  congregationId?: string;
  category?: EventCategory;
  department?: string;
}

/** AGE-03: as ocorrências de um período, nas congregações que o usuário vê, em ordem de início. */
export class ListOccurrencesUseCase {
  constructor(private readonly repository: CalendarEventRepository) {}

  async execute(
    context: RequestContext,
    access: CalendarAccess,
    query: OccurrencesQuery,
  ): Promise<OccurrenceView[]> {
    const from = CalendarDate.parse(query.from, 'from').value;
    const to = CalendarDate.parse(query.to, 'to').value;
    if (to < from) {
      throw new ValidationError(
        'to',
        'O fim do período não pode ser antes do começo.',
      );
    }
    if (daysBetween(from, to) > MAX_RANGE_DAYS) {
      throw new ValidationError(
        'to',
        'Peça no máximo um ano de agenda por vez.',
      );
    }

    let congregationIds = access.readableCongregations();
    if (query.congregationId) {
      const wanted = CongregationId.of(query.congregationId);
      // Congregação fora do escopo: nada (e não um erro que revelaria se ela existe).
      congregationIds = access.canRead(wanted) ? [wanted] : [];
    }

    const events = await this.repository.findInRange(context.organizationId, {
      congregationIds,
      from,
      to,
      category: query.category ?? null,
      department: query.department ?? null,
    });
    return events
      .flatMap((event) =>
        occurrencesBetween(event.details, event.overrides, from, to).map((o) =>
          toOccurrenceView(event, o),
        ),
      )
      .sort(
        (a, b) =>
          a.start.localeCompare(b.start) || a.title.localeCompare(b.title),
      );
  }
}

export class GetEventUseCase {
  constructor(private readonly repository: CalendarEventRepository) {}

  async execute(
    context: RequestContext,
    access: CalendarAccess,
    id: string,
  ): Promise<CalendarEventView> {
    const event = await loadVisible(this.repository, context, access, id);
    return toEventView(event, access.canWrite(event.congregationId));
  }
}

export interface EventCommand extends EventInput {
  congregationId: string;
}

/** AGE-01 e AGE-02: cadastra um evento (único ou repetido). */
export class CreateEventUseCase {
  constructor(
    private readonly repository: CalendarEventRepository,
    private readonly directory: CongregationDirectory,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CalendarAccess,
    command: EventCommand,
  ): Promise<CalendarEventView> {
    const details = toDetails(command);
    const congregationId = await writableCongregation(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const event = CalendarEvent.create({
      id: EventId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      details,
    });
    await this.repository.add(event);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'calendar.event_created',
      entity: 'calendar_event',
      entityId: event.id,
      metadata: { congregationId, recurring: details.recurrence !== null },
    });
    return toEventView(event, true);
  }
}

/** Altera o evento (a série inteira). Mudar de congregação exige escrever nas duas. */
export class UpdateEventUseCase {
  constructor(
    private readonly repository: CalendarEventRepository,
    private readonly directory: CongregationDirectory,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CalendarAccess,
    id: string,
    command: EventCommand,
  ): Promise<CalendarEventView> {
    const details = toDetails(command);
    const event = await loadWritable(this.repository, context, access, id);
    const congregationId =
      command.congregationId === event.congregationId
        ? event.congregationId
        : await writableCongregation(
            this.directory,
            context,
            access,
            command.congregationId,
          );
    event.edit(details, congregationId);
    await this.repository.save(event);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'calendar.event_updated',
      entity: 'calendar_event',
      entityId: event.id,
      metadata: { congregationId },
    });
    return toEventView(event, true);
  }
}

export class DeleteEventUseCase {
  constructor(
    private readonly repository: CalendarEventRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CalendarAccess,
    id: string,
  ): Promise<void> {
    const event = await loadWritable(this.repository, context, access, id);
    await this.repository.remove(context.organizationId, event.id);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'calendar.event_deleted',
      entity: 'calendar_event',
      entityId: event.id,
      metadata: { congregationId: event.congregationId },
    });
  }
}

/** AGE-02: muda só uma ocorrência (ou a cancela, com a situação Cancelado). */
export class ChangeOccurrenceUseCase {
  constructor(
    private readonly repository: CalendarEventRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CalendarAccess,
    id: string,
    date: string,
    input: OccurrenceInput,
  ): Promise<CalendarEventView> {
    const occurrenceDate = CalendarDate.parse(date, 'date').value;
    const override = toOverride(input);
    const event = await loadWritable(this.repository, context, access, id);
    event.changeOccurrence(occurrenceDate, override);
    await this.repository.save(event);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'calendar.occurrence_changed',
      entity: 'calendar_event',
      entityId: event.id,
      metadata: { occurrenceDate, status: override.status },
    });
    return toEventView(event, true);
  }
}

/** Desfaz a exceção: a ocorrência volta a seguir a regra. */
export class RestoreOccurrenceUseCase {
  constructor(
    private readonly repository: CalendarEventRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: CalendarAccess,
    id: string,
    date: string,
  ): Promise<CalendarEventView> {
    const occurrenceDate = CalendarDate.parse(date, 'date').value;
    const event = await loadWritable(this.repository, context, access, id);
    event.restoreOccurrence(occurrenceDate);
    await this.repository.save(event);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'calendar.occurrence_restored',
      entity: 'calendar_event',
      entityId: event.id,
      metadata: { occurrenceDate },
    });
    return toEventView(event, true);
  }
}

export interface ConflictCheck {
  congregationId: string;
  location: string | null;
  start: string;
  end: string;
  recurrence: EventInput['recurrence'];
  excludeEventId: string | null;
}

/**
 * AGE-04: as ocorrências de OUTROS eventos que disputariam o mesmo local no mesmo horário. Avisa, não impede (ADR 0024,
 * item 4). Para um evento repetido, olha os próximos 12 meses a partir do primeiro dia.
 */
export class CheckConflictsUseCase {
  constructor(private readonly repository: CalendarEventRepository) {}

  async execute(
    context: RequestContext,
    access: CalendarAccess,
    check: ConflictCheck,
  ): Promise<OccurrenceView[]> {
    const congregationId = CongregationId.of(check.congregationId);
    if (!access.canRead(congregationId) || check.location === null) return [];
    const details = toDetails({
      title: 'Verificação',
      description: null,
      location: check.location,
      responsible: null,
      department: null,
      category: 'OTHER',
      isPublic: false,
      status: 'PLANNED',
      start: check.start,
      end: check.end,
      recurrence: check.recurrence,
    });
    const from = details.start.date;
    const to = details.recurrence
      ? plusDays(from, CONFLICT_HORIZON_DAYS)
      : details.end.date;
    const candidate = occurrencesBetween(details, new Map(), from, to);

    const others = await this.repository.findInRange(context.organizationId, {
      congregationIds: [congregationId],
      from,
      to,
      category: null,
      department: null,
    });
    const found: OccurrenceView[] = [];
    for (const event of others) {
      if (event.id === check.excludeEventId) continue;
      for (const occurrence of occurrencesBetween(
        event.details,
        event.overrides,
        from,
        to,
      )) {
        if (candidate.some((mine) => clashes(mine, occurrence))) {
          found.push(toOccurrenceView(event, occurrence));
        }
      }
    }
    // shortcut: devolve no máximo 20 conflitos (o aviso não precisa listar todos); paginar se a tela pedir.
    return found.sort((a, b) => a.start.localeCompare(b.start)).slice(0, 20);
  }
}
