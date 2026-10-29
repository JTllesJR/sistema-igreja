import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  type CashView,
  type LessonQuery,
  type MagazinesQuery,
  type MagazinesView,
  type RecordCashRequest,
  type RecordMagazineRequest,
  type ReverseCashRequest,
  cashSchema,
  lessonQuerySchema,
  magazinesQuerySchema,
  magazinesSchema,
  recordCashRequestSchema,
  recordMagazineRequestSchema,
  reverseCashRequestSchema,
  sundaySchoolCreatedSchema,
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
  GetCashUseCase,
  GetMagazinesUseCase,
  RecordCashEntryUseCase,
  RecordMagazineUseCase,
  RemoveMagazineUseCase,
  ReverseCashEntryUseCase,
} from '../../application/cash-magazines.use-cases.js';
import {
  SUNDAY_SCHOOL_CASH_READ,
  SUNDAY_SCHOOL_READ,
  SUNDAY_SCHOOL_WRITE,
} from '../../sunday-school.permissions.js';
import { sundaySchoolAccessFrom as accessOf } from './sunday-school-access.factory.js';

const idPipe = new ZodValidationPipe(z.uuid());

/** O caixa da EBD e as revistas (ADR 0025, itens 5 e 6). */
@Controller('sunday-school')
export class CashMagazinesController {
  constructor(
    @Inject(GetCashUseCase) private readonly getCash: GetCashUseCase,
    @Inject(RecordCashEntryUseCase)
    private readonly recordCash: RecordCashEntryUseCase,
    @Inject(ReverseCashEntryUseCase)
    private readonly reverseCash: ReverseCashEntryUseCase,
    @Inject(GetMagazinesUseCase)
    private readonly getMagazines: GetMagazinesUseCase,
    @Inject(RecordMagazineUseCase)
    private readonly recordMagazine: RecordMagazineUseCase,
    @Inject(RemoveMagazineUseCase)
    private readonly removeMagazine: RemoveMagazineUseCase,
  ) {}

  @RequirePermission(SUNDAY_SCHOOL_CASH_READ)
  @ApiDoc({
    summary:
      'O caixa da EBD: lançamentos avulsos e as ofertas dos domingos fechados, com o saldo.',
    response: cashSchema,
  })
  @Get('cash')
  cash(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(lessonQuerySchema)) query: LessonQuery,
  ): Promise<CashView> {
    return this.getCash.execute(context, accessOf(policy), query);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Lança uma oferta avulsa (entrada) ou uma despesa (saída).',
    description: 'Saída maior que o saldo é recusada (422).',
    response: sundaySchoolCreatedSchema,
  })
  @Post('cash/entries')
  addCash(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(recordCashRequestSchema))
    body: RecordCashRequest,
  ): Promise<{ id: string }> {
    return this.recordCash.execute(context, accessOf(policy), body);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary:
      'Estorna um lançamento avulso (um lançamento novo, de sentido contrário).',
    description: 'Uma vez só; não pode deixar o caixa negativo.',
    response: sundaySchoolCreatedSchema,
  })
  @Post('cash/entries/:id/reverse')
  reverse(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(reverseCashRequestSchema))
    body: ReverseCashRequest,
  ): Promise<{ id: string }> {
    return this.reverseCash.execute(context, accessOf(policy), id, body);
  }

  @RequirePermission(SUNDAY_SCHOOL_READ)
  @ApiDoc({
    summary: 'As revistas do trimestre: estoque por título e os movimentos.',
    response: magazinesSchema,
  })
  @Get('magazines')
  magazines(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(magazinesQuerySchema)) query: MagazinesQuery,
  ): Promise<MagazinesView> {
    return this.getMagazines.execute(context, accessOf(policy), query);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Registra a chegada de revistas ou a entrega a uma classe.',
    description: 'Entregar mais do que há no trimestre é recusado (422).',
    response: sundaySchoolCreatedSchema,
  })
  @Post('magazines')
  addMagazine(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(recordMagazineRequestSchema))
    body: RecordMagazineRequest,
  ): Promise<{ id: string }> {
    return this.recordMagazine.execute(context, accessOf(policy), body);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Desfaz um movimento de revistas lançado errado.',
    description: 'Recusa (422) se o estoque do trimestre ficasse negativo.',
    response: null,
  })
  @Delete('magazines/:id')
  @HttpCode(204)
  async removeMovement(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    await this.removeMagazine.execute(context, accessOf(policy), id);
  }
}
