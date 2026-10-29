import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type LessonQuery,
  type LessonReport,
  type LessonSummary,
  type LessonView,
  type RecordClassRequest,
  type ReopenLessonRequest,
  lessonQuerySchema,
  lessonReportSchema,
  lessonSchema,
  lessonSummaryListSchema,
  recordClassRequestSchema,
  reopenLessonRequestSchema,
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
  CloseLessonUseCase,
  GetLessonUseCase,
  GetReportUseCase,
  ListLessonsUseCase,
  RecordClassUseCase,
  ReopenLessonUseCase,
} from '../../application/lessons.use-cases.js';
import {
  SUNDAY_SCHOOL_CLOSE,
  SUNDAY_SCHOOL_READ,
  SUNDAY_SCHOOL_WRITE,
} from '../../sunday-school.permissions.js';
import { sundaySchoolAccessFrom as accessOf } from './sunday-school-access.factory.js';

const datePipe = new ZodValidationPipe(
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.'),
);
const idPipe = new ZodValidationPipe(z.uuid());
const congregationOnly = new ZodValidationPipe(lessonQuerySchema);

/** Os domingos da EBD (ADR 0025, item 4): a chamada por classe, o fechamento e o Relatório Dominical. */
@Controller('sunday-school/lessons')
export class LessonsController {
  constructor(
    @Inject(ListLessonsUseCase)
    private readonly listLessons: ListLessonsUseCase,
    @Inject(GetLessonUseCase) private readonly getLesson: GetLessonUseCase,
    @Inject(RecordClassUseCase)
    private readonly recordClass: RecordClassUseCase,
    @Inject(CloseLessonUseCase)
    private readonly closeLesson: CloseLessonUseCase,
    @Inject(ReopenLessonUseCase)
    private readonly reopenLesson: ReopenLessonUseCase,
    @Inject(GetReportUseCase) private readonly getReport: GetReportUseCase,
  ) {}

  @RequirePermission(SUNDAY_SCHOOL_READ)
  @ApiDoc({
    summary: 'Os domingos recentes da congregação, com os números somados.',
    response: lessonSummaryListSchema,
  })
  @Get()
  list(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(congregationOnly) query: LessonQuery,
  ): Promise<LessonSummary[]> {
    return this.listLessons.execute(context, accessOf(policy), query);
  }

  @RequirePermission(SUNDAY_SCHOOL_READ)
  @ApiDoc({
    summary:
      'O domingo para lançar: a chamada de cada classe (matriculados na data) e o que já foi lançado.',
    description:
      'A leitura dos nomes dos alunos vai para a trilha de auditoria.',
    response: lessonSchema,
  })
  @Get(':date')
  one(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('date', datePipe) date: string,
    @Query(congregationOnly) query: LessonQuery,
  ): Promise<LessonView> {
    return this.getLesson.execute(context, accessOf(policy), {
      ...query,
      date,
    });
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary:
      'Lança (ou relança) uma classe no domingo: presentes, visitantes e oferta.',
    description:
      'Recusa (422) presente que não estava matriculado na classe nesta data, e domingo fechado.',
    response: null,
  })
  @Put(':date/classes/:classId')
  @HttpCode(204)
  async record(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('date', datePipe) date: string,
    @Param('classId', idPipe) classId: string,
    @Body(new ZodValidationPipe(recordClassRequestSchema))
    body: RecordClassRequest,
  ): Promise<void> {
    await this.recordClass.execute(context, accessOf(policy), {
      ...body,
      date,
      classId,
    });
  }

  @RequirePermission(SUNDAY_SCHOOL_CLOSE)
  @ApiDoc({ summary: 'Fecha o domingo: nada mais muda.', response: null })
  @Post(':date/close')
  @HttpCode(204)
  async close(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('date', datePipe) date: string,
    @Body(congregationOnly) body: LessonQuery,
  ): Promise<void> {
    await this.closeLesson.execute(context, accessOf(policy), {
      ...body,
      date,
    });
  }

  @RequirePermission(SUNDAY_SCHOOL_CLOSE)
  @ApiDoc({
    summary: 'Reabre um domingo fechado, com o motivo (que fica guardado).',
    response: null,
  })
  @Post(':date/reopen')
  @HttpCode(204)
  async reopen(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('date', datePipe) date: string,
    @Body(new ZodValidationPipe(reopenLessonRequestSchema))
    body: ReopenLessonRequest,
  ): Promise<void> {
    await this.reopenLesson.execute(context, accessOf(policy), {
      ...body,
      date,
    });
  }

  @RequirePermission(SUNDAY_SCHOOL_READ)
  @ApiDoc({
    summary:
      'O Relatório Dominical: cargos vigentes na data, quadro das classes e a comparação com o domingo anterior.',
    response: lessonReportSchema,
  })
  @Get(':date/report')
  report(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('date', datePipe) date: string,
    @Query(congregationOnly) query: LessonQuery,
  ): Promise<LessonReport> {
    return this.getReport.execute(context, accessOf(policy), {
      ...query,
      date,
    });
  }
}
