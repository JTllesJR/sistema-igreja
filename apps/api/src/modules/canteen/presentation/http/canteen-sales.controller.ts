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
  type CancelRequest,
  type CanteenMemberSearch,
  type CanteenQuery,
  type CreditLimitRequest,
  type DebtorsView,
  type MemberCreditQuery,
  type MemberCreditView,
  type OpenRegisterRequest,
  type ReceivePaymentRequest,
  type RegisterQuery,
  type RegisterView,
  type SellRequest,
  cancelRequestSchema,
  canteenCreatedSchema,
  canteenMemberListSchema,
  canteenMemberSearchSchema,
  canteenQuerySchema,
  creditLimitRequestSchema,
  debtorsSchema,
  memberCreditQuerySchema,
  memberCreditSchema,
  openRegisterRequestSchema,
  receivePaymentRequestSchema,
  registerQuerySchema,
  registerSchema,
  saleCreatedSchema,
  sellRequestSchema,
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
  CancelPaymentUseCase,
  CancelSaleUseCase,
  GetMemberCreditUseCase,
  GetRegisterUseCase,
  ListDebtorsUseCase,
  OpenRegisterUseCase,
  ReceivePaymentUseCase,
  SearchCanteenMembersUseCase,
  SellUseCase,
  SetCreditLimitUseCase,
} from '../../application/sales.use-cases.js';
import {
  CANTEEN_MANAGE,
  CANTEEN_READ,
  CANTEEN_SELL,
} from '../../canteen.permissions.js';
import { canteenAccessFrom } from './canteen.controller.js';

const idPipe = new ZodValidationPipe(z.uuid());

/** Adaptador HTTP do caixa rápido e do fiado da Cantina (ADR 0027, item 9). */
@Controller('canteen')
export class CanteenSalesController {
  constructor(
    @Inject(GetRegisterUseCase)
    private readonly getRegister: GetRegisterUseCase,
    @Inject(OpenRegisterUseCase)
    private readonly openRegister: OpenRegisterUseCase,
    @Inject(SellUseCase) private readonly sellUseCase: SellUseCase,
    @Inject(CancelSaleUseCase) private readonly cancelSale: CancelSaleUseCase,
    @Inject(SearchCanteenMembersUseCase)
    private readonly searchMembers: SearchCanteenMembersUseCase,
    @Inject(ListDebtorsUseCase)
    private readonly listDebtors: ListDebtorsUseCase,
    @Inject(GetMemberCreditUseCase)
    private readonly memberCredit: GetMemberCreditUseCase,
    @Inject(ReceivePaymentUseCase)
    private readonly receivePayment: ReceivePaymentUseCase,
    @Inject(CancelPaymentUseCase)
    private readonly cancelPayment: CancelPaymentUseCase,
    @Inject(SetCreditLimitUseCase)
    private readonly setCreditLimit: SetCreditLimitUseCase,
  ) {}

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary: 'O caixa do dia (data do celular): vendas, recebimentos e totais.',
    description:
      'Sem caixa aberto no dia, `session` vem nulo. Nomes de membros do fiado: leitura auditada.',
    response: registerSchema,
  })
  @Get('register')
  register(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(registerQuerySchema)) query: RegisterQuery,
  ): Promise<RegisterView> {
    return this.getRegister.execute(context, canteenAccessFrom(policy), query);
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Abre o caixa do dia com o troco da gaveta.',
    description:
      'Um por congregação e dia (409). A data é a do celular; longe do relógio do servidor, 422.',
    response: canteenCreatedSchema,
  })
  @Post('register')
  open(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(openRegisterRequestSchema))
    body: OpenRegisterRequest,
  ): Promise<{ id: string }> {
    return this.openRegister.execute(context, canteenAccessFrom(policy), body);
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary: 'Vende no caixa: produto e quantidade; o preço vem do cardápio.',
    description:
      'Fiado exige membro; dívida com mais de um mês ou acima do limite: 422 com o motivo.',
    response: saleCreatedSchema,
  })
  @Post('sales')
  sell(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(sellRequestSchema)) body: SellRequest,
  ): Promise<{ id: string; totalCents: number }> {
    return this.sellUseCase.execute(context, canteenAccessFrom(policy), body);
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary: 'Cancela uma venda, com motivo (uma vez).',
    description: 'Fiado já pago: 422 (cancele o recebimento antes).',
    response: null,
  })
  @Post('sales/:id/cancel')
  @HttpCode(204)
  async cancel(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cancelRequestSchema)) body: CancelRequest,
  ): Promise<void> {
    await this.cancelSale.execute(context, canteenAccessFrom(policy), {
      id,
      reason: body.reason,
    });
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary: 'Busca mínima de membros da congregação para o fiado (auditada).',
    response: canteenMemberListSchema,
  })
  @Get('members')
  members(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenMemberSearchSchema))
    query: CanteenMemberSearch,
  ): Promise<{ id: string; fullName: string }[]> {
    return this.searchMembers.execute(
      context,
      canteenAccessFrom(policy),
      query,
    );
  }

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'Quem deve no fiado, quanto e desde quando, com o limite da congregação.',
    description: 'Leitura de dado sensível: auditada antes de responder.',
    response: debtorsSchema,
  })
  @Get('credit')
  debtors(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenQuerySchema)) query: CanteenQuery,
  ): Promise<DebtorsView> {
    return this.listDebtors.execute(context, canteenAccessFrom(policy), query);
  }

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'O extrato do fiado de um membro: dívida, desde quando, fiados e recebimentos.',
    response: memberCreditSchema,
  })
  @Get('credit/member')
  credit(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(memberCreditQuerySchema))
    query: MemberCreditQuery,
  ): Promise<MemberCreditView> {
    return this.memberCredit.execute(context, canteenAccessFrom(policy), query);
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary:
      'Recebe fiado num caixa (dinheiro, PIX ou cartão), até o valor da dívida.',
    response: canteenCreatedSchema,
  })
  @Post('credit/payments')
  receive(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(receivePaymentRequestSchema))
    body: ReceivePaymentRequest,
  ): Promise<{ id: string }> {
    return this.receivePayment.execute(
      context,
      canteenAccessFrom(policy),
      body,
    );
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary: 'Cancela um recebimento de fiado, com motivo (a dívida volta).',
    response: null,
  })
  @Post('credit/payments/:id/cancel')
  @HttpCode(204)
  async cancelReceipt(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cancelRequestSchema)) body: CancelRequest,
  ): Promise<void> {
    await this.cancelPayment.execute(context, canteenAccessFrom(policy), {
      id,
      reason: body.reason,
    });
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary:
      'Define o limite do fiado da congregação (nulo tira; zero desliga).',
    response: null,
  })
  @Put('credit/limit')
  @HttpCode(204)
  async limit(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(creditLimitRequestSchema))
    body: CreditLimitRequest,
  ): Promise<void> {
    await this.setCreditLimit.execute(context, canteenAccessFrom(policy), body);
  }
}
