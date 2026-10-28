import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type CalendarEventView,
  type ConflictCheckRequest,
  type EventRequest,
  type Occurrence,
  type OccurrenceChangeRequest,
  type OccurrencesQuery,
  calendarEventSchema,
  conflictCheckRequestSchema,
  eventRequestSchema,
  occurrenceChangeRequestSchema,
  occurrenceListSchema,
  occurrencesQuerySchema,
} from '@igreja/contracts';
import { z } from 'zod';
import {
  CurrentContext,
  RequirePermission,
} from '../../../../platform/http/access-control.js';
import { ZodValidationPipe } from '../../../../platform/http/zod-validation.pipe.js';
import { ApiDoc } from '../../../../platform/openapi/api-doc.decorator.js';
import type { RequestContext } from '../../../../shared/application/request-context.js';
// Só a API pública do módulo `identity-access` (ADR 0001).
import {
  type AccessPolicy,
  CurrentPolicy,
} from '../../../identity-access/index.js';
import {
  ChangeOccurrenceUseCase,
  CheckConflictsUseCase,
  CreateEventUseCase,
  DeleteEventUseCase,
  GetEventUseCase,
  ListOccurrencesUseCase,
  RestoreOccurrenceUseCase,
  UpdateEventUseCase,
} from '../../application/calendar.use-cases.js';
import { CALENDAR_READ, CALENDAR_WRITE } from '../../calendar.permissions.js';
import { calendarAccessFrom } from './calendar-access.factory.js';

const idPipe = new ZodValidationPipe(z.uuid());
const datePipe = new ZodValidationPipe(
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.'),
);

/**
 * Adaptador HTTP da agenda (ADR 0024). A igreja vem do token; o escopo de congregações vem da política do usuário
 * (`calendarAccessFrom`). Evento que o usuário não vê responde 404, igual a um inexistente.
 */
@Controller('calendar')
export class CalendarController {
  constructor(
    @Inject(ListOccurrencesUseCase)
    private readonly listOccurrences: ListOccurrencesUseCase,
    @Inject(GetEventUseCase) private readonly getEvent: GetEventUseCase,
    @Inject(CreateEventUseCase)
    private readonly createEvent: CreateEventUseCase,
    @Inject(UpdateEventUseCase)
    private readonly updateEvent: UpdateEventUseCase,
    @Inject(DeleteEventUseCase)
    private readonly deleteEvent: DeleteEventUseCase,
    @Inject(ChangeOccurrenceUseCase)
    private readonly changeOccurrence: ChangeOccurrenceUseCase,
    @Inject(RestoreOccurrenceUseCase)
    private readonly restoreOccurrence: RestoreOccurrenceUseCase,
    @Inject(CheckConflictsUseCase)
    private readonly checkConflicts: CheckConflictsUseCase,
  ) {}

  @RequirePermission(CALENDAR_READ)
  @ApiDoc({
    summary:
      'As ocorrências de um período (agenda), nas congregações que o usuário vê.',
    description:
      'Expande os eventos repetidos e aplica as exceções. Período de no máximo um ano. Em ordem de início.',
    response: occurrenceListSchema,
  })
  @Get('occurrences')
  occurrences(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(occurrencesQuerySchema))
    query: OccurrencesQuery,
  ): Promise<Occurrence[]> {
    return this.listOccurrences.execute(
      context,
      calendarAccessFrom(policy),
      query,
    );
  }

  @RequirePermission(CALENDAR_READ)
  @ApiDoc({
    summary: 'Um evento, com a regra de repetição e as exceções.',
    response: calendarEventSchema,
  })
  @Get('events/:id')
  event(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<CalendarEventView> {
    return this.getEvent.execute(context, calendarAccessFrom(policy), id);
  }

  @RequirePermission(CALENDAR_WRITE)
  @ApiDoc({
    summary: 'Cadastra um evento (único ou repetido).',
    response: calendarEventSchema,
  })
  @Post('events')
  create(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(eventRequestSchema)) body: EventRequest,
  ): Promise<CalendarEventView> {
    return this.createEvent.execute(context, calendarAccessFrom(policy), body);
  }

  @RequirePermission(CALENDAR_WRITE)
  @ApiDoc({
    summary: 'Altera um evento (a série inteira, se ele se repete).',
    description:
      'Mudar o início ou a regra de um evento repetido descarta as exceções das ocorrências.',
    response: calendarEventSchema,
  })
  @Put('events/:id')
  update(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(eventRequestSchema)) body: EventRequest,
  ): Promise<CalendarEventView> {
    return this.updateEvent.execute(
      context,
      calendarAccessFrom(policy),
      id,
      body,
    );
  }

  @RequirePermission(CALENDAR_WRITE)
  @ApiDoc({
    summary: 'Exclui um evento (e todas as ocorrências).',
    response: null,
  })
  @Delete('events/:id')
  @HttpCode(204)
  async remove(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    await this.deleteEvent.execute(context, calendarAccessFrom(policy), id);
  }

  @RequirePermission(CALENDAR_WRITE)
  @ApiDoc({
    summary:
      'Muda só uma ocorrência de um evento repetido (horário, local ou situação).',
    description:
      'A data é a original da ocorrência. Situação Cancelado = cancelar só esta.',
    response: calendarEventSchema,
  })
  @Put('events/:id/occurrences/:date')
  change(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Param('date', datePipe) date: string,
    @Body(new ZodValidationPipe(occurrenceChangeRequestSchema))
    body: OccurrenceChangeRequest,
  ): Promise<CalendarEventView> {
    return this.changeOccurrence.execute(
      context,
      calendarAccessFrom(policy),
      id,
      date,
      body,
    );
  }

  @RequirePermission(CALENDAR_WRITE)
  @ApiDoc({
    summary: 'Desfaz a mudança de uma ocorrência: ela volta a seguir a regra.',
    response: calendarEventSchema,
  })
  @Delete('events/:id/occurrences/:date')
  restore(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Param('date', datePipe) date: string,
  ): Promise<CalendarEventView> {
    return this.restoreOccurrence.execute(
      context,
      calendarAccessFrom(policy),
      id,
      date,
    );
  }

  @RequirePermission(CALENDAR_READ)
  @ApiDoc({
    summary:
      'Conflitos de local e horário antes de salvar (avisa, não impede).',
    description:
      'Outros eventos da mesma congregação no mesmo local com horário sobreposto. Repetido: olha os próximos 12 meses.',
    response: occurrenceListSchema,
  })
  @Post('conflicts')
  @HttpCode(200)
  conflicts(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(conflictCheckRequestSchema))
    body: ConflictCheckRequest,
  ): Promise<Occurrence[]> {
    return this.checkConflicts.execute(
      context,
      calendarAccessFrom(policy),
      body,
    );
  }
}
