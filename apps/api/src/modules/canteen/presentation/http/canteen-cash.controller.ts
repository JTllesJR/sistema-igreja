import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  type CancelRequest,
  type CanteenPeriod,
  type CashEntryRequest,
  type CloseRegisterRequest,
  type ClosingView,
  type RegisterHistory,
  type SalesReport,
  cancelRequestSchema,
  canteenCreatedSchema,
  canteenPeriodSchema,
  cashEntryRequestSchema,
  closeRegisterRequestSchema,
  closingSchema,
  registerHistorySchema,
  salesReportSchema,
} from '@igreja/contracts';
import { z } from 'zod';
import {
  CurrentContext,
  RequirePermission,
} from '../../../../platform/http/access-control.js';
import { ZodValidationPipe } from '../../../../platform/http/zod-validation.pipe.js';
import { ApiDoc } from '../../../../platform/openapi/api-doc.decorator.js';
import type { RequestContext } from '../../../../shared/application/request-context.js';
import {
  type AccessPolicy,
  CurrentPolicy,
} from '../../../identity-access/index.js';
import {
  CloseRegisterUseCase,
  GetSalesReportUseCase,
  ListRegistersUseCase,
  RecordCashEntryUseCase,
  ReverseCashEntryUseCase,
} from '../../application/cash.use-cases.js';
import {
  CANTEEN_CASH_READ,
  CANTEEN_MANAGE,
  CANTEEN_READ,
} from '../../canteen.permissions.js';
import { canteenAccessFrom } from './canteen.controller.js';

const idPipe = new ZodValidationPipe(z.uuid());

/** Adaptador HTTP dos movimentos, do fechamento, do histórico dos caixas e do relatório (ADR 0027, item 10). */
@Controller('canteen')
export class CanteenCashController {
  constructor(
    @Inject(RecordCashEntryUseCase)
    private readonly recordEntry: RecordCashEntryUseCase,
    @Inject(ReverseCashEntryUseCase)
    private readonly reverseEntry: ReverseCashEntryUseCase,
    @Inject(CloseRegisterUseCase)
    private readonly closeRegister: CloseRegisterUseCase,
    @Inject(ListRegistersUseCase)
    private readonly listRegisters: ListRegistersUseCase,
    @Inject(GetSalesReportUseCase)
    private readonly salesReport: GetSalesReportUseCase,
  ) {}

  // A porta é a leitura da Cantina: reforço e sangria exigem vender; despesa, cuidar (o caso de uso decide).
  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'Lança reforço, sangria (dinheiro, quem vende) ou despesa (quem cuida) num caixa aberto.',
    description: 'Caixa fechado: 422.',
    response: canteenCreatedSchema,
  })
  @Post('cash-entries')
  record(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(cashEntryRequestSchema)) body: CashEntryRequest,
  ): Promise<{ id: string }> {
    return this.recordEntry.execute(context, canteenAccessFrom(policy), body);
  }

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'Estorna um movimento do caixa, com motivo (uma vez, no mesmo caixa aberto).',
    response: canteenCreatedSchema,
  })
  @Post('cash-entries/:id/reverse')
  reverse(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cancelRequestSchema)) body: CancelRequest,
  ): Promise<{ id: string }> {
    return this.reverseEntry.execute(context, canteenAccessFrom(policy), {
      id,
      reason: body.reason,
    });
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary:
      'Fecha o caixa com o dinheiro contado: grava o esperado, o contado e a diferença.',
    description: 'Fecha uma vez; depois, nada mais entra nem sai deste caixa.',
    response: closingSchema,
  })
  @Post('register/:id/close')
  close(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(closeRegisterRequestSchema))
    body: CloseRegisterRequest,
  ): Promise<ClosingView> {
    return this.closeRegister.execute(context, canteenAccessFrom(policy), {
      sessionId: id,
      ...body,
    });
  }

  @RequirePermission(CANTEEN_CASH_READ)
  @ApiDoc({
    summary:
      'O histórico dos caixas do período (até 3 meses): totais, movimentos e fechamento.',
    description:
      'A consulta do Tesoureiro: sem nomes de membros nem quem deve.',
    response: registerHistorySchema,
  })
  @Get('registers')
  registers(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenPeriodSchema)) query: CanteenPeriod,
  ): Promise<RegisterHistory> {
    return this.listRegisters.execute(
      context,
      canteenAccessFrom(policy),
      query,
    );
  }

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'Relatório de vendas do período: por forma, por dia e por produto (com a hora de mais venda).',
    response: salesReportSchema,
  })
  @Get('reports/sales')
  report(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenPeriodSchema)) query: CanteenPeriod,
  ): Promise<SalesReport> {
    return this.salesReport.execute(context, canteenAccessFrom(policy), query);
  }
}
