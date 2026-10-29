import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module.js';
import { PrismaService } from '../../platform/database/prisma.service.js';
import type { AuditLog } from '../../shared/application/audit-log.js';
import type { Clock } from '../../shared/application/clock.js';
import type { IdGenerator } from '../../shared/application/id-generator.js';
import { SystemClock } from '../../shared/infrastructure/system-clock.js';
import { UuidV7IdGenerator } from '../../shared/infrastructure/uuid-v7-id-generator.js';
import { AUDIT_LOG, AuditModule } from '../audit/index.js';
import { MEMBER_QUERIES, MembersModule } from '../members/index.js';
import type { MemberQueries } from '../members/index.js';
import {
  ORGANIZATION_QUERIES,
  OrganizationModule,
} from '../organization/index.js';
import type { OrganizationQueries } from '../organization/index.js';
import type {
  CongregationDirectory,
  MemberDirectory,
} from './application/ports.js';
import {
  AnonymizeStudentUseCase,
  CreateClassUseCase,
  CreateStudentUseCase,
  EndTermUseCase,
  ListClassesUseCase,
  ListStudentsUseCase,
  ListTermsUseCase,
  MoveStudentUseCase,
  SearchMembersUseCase,
  StartTermUseCase,
  UpdateClassUseCase,
  UpdateGuestUseCase,
} from './application/sunday-school.use-cases.js';
import {
  CloseLessonUseCase,
  GetLessonUseCase,
  GetReportUseCase,
  ListLessonsUseCase,
  RecordClassUseCase,
  ReopenLessonUseCase,
} from './application/lessons.use-cases.js';
import {
  GetCashUseCase,
  GetMagazinesUseCase,
  RecordCashEntryUseCase,
  RecordMagazineUseCase,
  RemoveMagazineUseCase,
  ReverseCashEntryUseCase,
} from './application/cash-magazines.use-cases.js';
import type {
  CashRepository,
  ClassRepository,
  LessonRepository,
  MagazineRepository,
  StudentRepository,
  TermRepository,
} from './domain/sunday-school.repositories.js';
import {
  MemberQueriesDirectory,
  OrganizationQueriesCongregationDirectory,
} from './infrastructure/directories.js';
import {
  PrismaCashRepository,
  PrismaClassRepository,
  PrismaLessonRepository,
  PrismaMagazineRepository,
  PrismaStudentRepository,
  PrismaTermRepository,
} from './infrastructure/prisma-sunday-school.repositories.js';
import { CashMagazinesController } from './presentation/http/cash-magazines.controller.js';
import { LessonsController } from './presentation/http/lessons.controller.js';
import { SundaySchoolController } from './presentation/http/sunday-school.controller.js';
import {
  CASH_REPOSITORY,
  CLASS_REPOSITORY,
  CLOCK,
  CONGREGATION_DIRECTORY,
  ID_GENERATOR,
  LESSON_REPOSITORY,
  MAGAZINE_REPOSITORY,
  MEMBER_DIRECTORY,
  STUDENT_REPOSITORY,
  TERM_REPOSITORY,
} from './sunday-school.tokens.js';

type Deps = {
  classes: ClassRepository;
  students: StudentRepository;
  terms: TermRepository;
  lessons: LessonRepository;
  cash: CashRepository;
  magazines: MagazineRepository;
  clock: Clock;
  congregations: CongregationDirectory;
  members: MemberDirectory;
  ids: IdGenerator;
  audit: AuditLog;
};
const ALL = [
  CLASS_REPOSITORY,
  STUDENT_REPOSITORY,
  TERM_REPOSITORY,
  LESSON_REPOSITORY,
  CASH_REPOSITORY,
  MAGAZINE_REPOSITORY,
  CLOCK,
  CONGREGATION_DIRECTORY,
  MEMBER_DIRECTORY,
  ID_GENERATOR,
  AUDIT_LOG,
];
/** Cada caso de uso recebe as dependências na ordem de `ALL` e pega as que usa (menos repetição que um provider por porta). */
const useCase = <T>(
  provide: abstract new (...args: never[]) => T,
  build: (d: Deps) => T,
) => ({
  provide,
  inject: ALL,
  useFactory: (
    classes: ClassRepository,
    students: StudentRepository,
    terms: TermRepository,
    lessons: LessonRepository,
    cash: CashRepository,
    magazines: MagazineRepository,
    clock: Clock,
    congregations: CongregationDirectory,
    members: MemberDirectory,
    ids: IdGenerator,
    audit: AuditLog,
  ) =>
    build({
      classes,
      students,
      terms,
      lessons,
      cash,
      magazines,
      clock,
      congregations,
      members,
      ids,
      audit,
    }),
});

// Raiz de composição: os casos de uso não têm decorators do Nest (a camada application é pura); aqui cada porta é ligada
// à sua implementação.
@Module({
  imports: [DatabaseModule, OrganizationModule, MembersModule, AuditModule],
  controllers: [
    SundaySchoolController,
    LessonsController,
    CashMagazinesController,
  ],
  providers: [
    {
      provide: CLASS_REPOSITORY,
      useFactory: (prisma: PrismaService) => new PrismaClassRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: STUDENT_REPOSITORY,
      useFactory: (prisma: PrismaService) =>
        new PrismaStudentRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: TERM_REPOSITORY,
      useFactory: (prisma: PrismaService) => new PrismaTermRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: CONGREGATION_DIRECTORY,
      useFactory: (queries: OrganizationQueries) =>
        new OrganizationQueriesCongregationDirectory(queries),
      inject: [ORGANIZATION_QUERIES],
    },
    {
      provide: MEMBER_DIRECTORY,
      useFactory: (queries: MemberQueries) =>
        new MemberQueriesDirectory(queries),
      inject: [MEMBER_QUERIES],
    },
    {
      provide: LESSON_REPOSITORY,
      useFactory: (prisma: PrismaService) => new PrismaLessonRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: CASH_REPOSITORY,
      useFactory: (prisma: PrismaService) => new PrismaCashRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: MAGAZINE_REPOSITORY,
      useFactory: (prisma: PrismaService) =>
        new PrismaMagazineRepository(prisma),
      inject: [PrismaService],
    },
    { provide: CLOCK, useFactory: () => new SystemClock() },
    { provide: ID_GENERATOR, useFactory: () => new UuidV7IdGenerator() },
    useCase(ListClassesUseCase, (d) => new ListClassesUseCase(d.classes)),
    useCase(
      CreateClassUseCase,
      (d) => new CreateClassUseCase(d.classes, d.congregations, d.ids, d.audit),
    ),
    useCase(
      UpdateClassUseCase,
      (d) => new UpdateClassUseCase(d.classes, d.audit),
    ),
    useCase(
      ListStudentsUseCase,
      (d) => new ListStudentsUseCase(d.students, d.members, d.audit),
    ),
    useCase(
      CreateStudentUseCase,
      (d) =>
        new CreateStudentUseCase(
          d.students,
          d.classes,
          d.congregations,
          d.members,
          d.ids,
          d.audit,
        ),
    ),
    useCase(
      UpdateGuestUseCase,
      (d) => new UpdateGuestUseCase(d.students, d.audit),
    ),
    useCase(
      MoveStudentUseCase,
      (d) => new MoveStudentUseCase(d.students, d.classes, d.audit),
    ),
    useCase(
      AnonymizeStudentUseCase,
      (d) => new AnonymizeStudentUseCase(d.students, d.audit),
    ),
    useCase(
      SearchMembersUseCase,
      (d) => new SearchMembersUseCase(d.members, d.audit),
    ),
    useCase(
      ListTermsUseCase,
      (d) => new ListTermsUseCase(d.terms, d.members, d.audit),
    ),
    useCase(
      StartTermUseCase,
      (d) =>
        new StartTermUseCase(
          d.terms,
          d.classes,
          d.congregations,
          d.members,
          d.ids,
          d.audit,
        ),
    ),
    useCase(EndTermUseCase, (d) => new EndTermUseCase(d.terms, d.audit)),
    useCase(GetCashUseCase, (d) => new GetCashUseCase(d.cash, d.lessons)),
    useCase(
      RecordCashEntryUseCase,
      (d) =>
        new RecordCashEntryUseCase(
          d.cash,
          d.lessons,
          d.congregations,
          d.ids,
          d.audit,
        ),
    ),
    useCase(
      ReverseCashEntryUseCase,
      (d) => new ReverseCashEntryUseCase(d.cash, d.lessons, d.ids, d.audit),
    ),
    useCase(GetMagazinesUseCase, (d) => new GetMagazinesUseCase(d.magazines)),
    useCase(
      RecordMagazineUseCase,
      (d) => new RecordMagazineUseCase(d.magazines, d.classes, d.ids, d.audit),
    ),
    useCase(
      RemoveMagazineUseCase,
      (d) => new RemoveMagazineUseCase(d.magazines, d.audit),
    ),
    useCase(ListLessonsUseCase, (d) => new ListLessonsUseCase(d.lessons)),
    useCase(
      GetLessonUseCase,
      (d) =>
        new GetLessonUseCase(
          d.lessons,
          d.classes,
          d.students,
          d.members,
          d.audit,
        ),
    ),
    useCase(
      RecordClassUseCase,
      (d) =>
        new RecordClassUseCase(
          d.lessons,
          d.classes,
          d.students,
          d.ids,
          d.audit,
        ),
    ),
    useCase(
      CloseLessonUseCase,
      (d) => new CloseLessonUseCase(d.lessons, d.clock, d.audit),
    ),
    useCase(
      ReopenLessonUseCase,
      (d) => new ReopenLessonUseCase(d.lessons, d.audit),
    ),
    useCase(
      GetReportUseCase,
      (d) =>
        new GetReportUseCase(
          d.lessons,
          d.classes,
          d.students,
          d.terms,
          d.members,
          d.audit,
        ),
    ),
  ],
})
export class SundaySchoolModule {}
