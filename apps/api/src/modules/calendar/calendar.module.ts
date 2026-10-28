import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module.js';
import { PrismaService } from '../../platform/database/prisma.service.js';
import type { AuditLog } from '../../shared/application/audit-log.js';
import type { IdGenerator } from '../../shared/application/id-generator.js';
import { UuidV7IdGenerator } from '../../shared/infrastructure/uuid-v7-id-generator.js';
import { AUDIT_LOG, AuditModule } from '../audit/index.js';
import {
  ORGANIZATION_QUERIES,
  OrganizationModule,
} from '../organization/index.js';
import type { OrganizationQueries } from '../organization/index.js';
import {
  ChangeOccurrenceUseCase,
  CheckConflictsUseCase,
  CreateEventUseCase,
  DeleteEventUseCase,
  GetEventUseCase,
  ListOccurrencesUseCase,
  RestoreOccurrenceUseCase,
  UpdateEventUseCase,
} from './application/calendar.use-cases.js';
import type { CongregationDirectory } from './application/congregation-directory.js';
import {
  CALENDAR_EVENT_REPOSITORY,
  CONGREGATION_DIRECTORY,
  ID_GENERATOR,
} from './calendar.tokens.js';
import type { CalendarEventRepository } from './domain/calendar-event.repository.js';
import { OrganizationQueriesCongregationDirectory } from './infrastructure/organization-queries-congregation-directory.js';
import { PrismaCalendarEventRepository } from './infrastructure/prisma-calendar-event.repository.js';
import { CalendarController } from './presentation/http/calendar.controller.js';

const REPOSITORY = [CALENDAR_EVENT_REPOSITORY];
const WITH_AUDIT = [CALENDAR_EVENT_REPOSITORY, AUDIT_LOG];

// Raiz de composição: os casos de uso não têm decorators do Nest (a camada application é pura); aqui cada porta é ligada
// à sua implementação.
@Module({
  imports: [DatabaseModule, OrganizationModule, AuditModule],
  controllers: [CalendarController],
  providers: [
    {
      provide: CALENDAR_EVENT_REPOSITORY,
      useFactory: (prisma: PrismaService) =>
        new PrismaCalendarEventRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: CONGREGATION_DIRECTORY,
      useFactory: (queries: OrganizationQueries) =>
        new OrganizationQueriesCongregationDirectory(queries),
      inject: [ORGANIZATION_QUERIES],
    },
    { provide: ID_GENERATOR, useFactory: () => new UuidV7IdGenerator() },
    {
      provide: ListOccurrencesUseCase,
      useFactory: (r: CalendarEventRepository) => new ListOccurrencesUseCase(r),
      inject: REPOSITORY,
    },
    {
      provide: GetEventUseCase,
      useFactory: (r: CalendarEventRepository) => new GetEventUseCase(r),
      inject: REPOSITORY,
    },
    {
      provide: CheckConflictsUseCase,
      useFactory: (r: CalendarEventRepository) => new CheckConflictsUseCase(r),
      inject: REPOSITORY,
    },
    {
      provide: CreateEventUseCase,
      useFactory: (
        r: CalendarEventRepository,
        d: CongregationDirectory,
        ids: IdGenerator,
        audit: AuditLog,
      ) => new CreateEventUseCase(r, d, ids, audit),
      inject: [
        CALENDAR_EVENT_REPOSITORY,
        CONGREGATION_DIRECTORY,
        ID_GENERATOR,
        AUDIT_LOG,
      ],
    },
    {
      provide: UpdateEventUseCase,
      useFactory: (
        r: CalendarEventRepository,
        d: CongregationDirectory,
        audit: AuditLog,
      ) => new UpdateEventUseCase(r, d, audit),
      inject: [CALENDAR_EVENT_REPOSITORY, CONGREGATION_DIRECTORY, AUDIT_LOG],
    },
    {
      provide: DeleteEventUseCase,
      useFactory: (r: CalendarEventRepository, audit: AuditLog) =>
        new DeleteEventUseCase(r, audit),
      inject: WITH_AUDIT,
    },
    {
      provide: ChangeOccurrenceUseCase,
      useFactory: (r: CalendarEventRepository, audit: AuditLog) =>
        new ChangeOccurrenceUseCase(r, audit),
      inject: WITH_AUDIT,
    },
    {
      provide: RestoreOccurrenceUseCase,
      useFactory: (r: CalendarEventRepository, audit: AuditLog) =>
        new RestoreOccurrenceUseCase(r, audit),
      inject: WITH_AUDIT,
    },
  ],
})
export class CalendarModule {}
