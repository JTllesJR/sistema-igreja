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
  type CanteenOrderView,
  type CanteenOrdersQuery,
  type CreateCanteenOrderRequest,
  type ReceiveCanteenOrderRequest,
  type UpdateCanteenOrderRequest,
  canteenOpenOrdersCountSchema,
  canteenOrderListSchema,
  canteenOrderReceivedSchema,
  canteenOrderSchema,
  canteenOrdersQuerySchema,
  canteenQuerySchema,
  createCanteenOrderRequestSchema,
  receiveCanteenOrderRequestSchema,
  updateCanteenOrderRequestSchema,
  type CanteenQuery,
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
  CancelOrderUseCase,
  CountOpenOrdersUseCase,
  CreateOrderUseCase,
  ListOrdersUseCase,
  ReceiveOrderUseCase,
  UpdateOrderUseCase,
} from '../../application/orders.use-cases.js';
import { CANTEEN_READ, CANTEEN_SELL } from '../../canteen.permissions.js';
import { canteenAccessFrom } from './canteen.controller.js';

const idPipe = new ZodValidationPipe(z.uuid());

/** Pedidos da Cantina (ADR 0033): itens e comprador antes de virar venda; receber cria a venda no caixa de hoje. */
@Controller('canteen/orders')
export class CanteenOrdersController {
  constructor(
    @Inject(CreateOrderUseCase) private readonly create: CreateOrderUseCase,
    @Inject(UpdateOrderUseCase) private readonly update: UpdateOrderUseCase,
    @Inject(CancelOrderUseCase) private readonly cancel: CancelOrderUseCase,
    @Inject(ReceiveOrderUseCase) private readonly receive: ReceiveOrderUseCase,
    @Inject(ListOrdersUseCase) private readonly list: ListOrdersUseCase,
    @Inject(CountOpenOrdersUseCase)
    private readonly count: CountOpenOrdersUseCase,
  ) {}

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'Pedidos abertos (os mais antigos primeiro) ou os recebidos num dia (auditada: tem nomes).',
    response: canteenOrderListSchema,
  })
  @Get()
  orders(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenOrdersQuerySchema))
    query: CanteenOrdersQuery,
  ): Promise<CanteenOrderView[]> {
    return this.list.execute(context, canteenAccessFrom(policy), query);
  }

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'Quantos pedidos estão abertos (a bolinha da barra): só o número, sem nomes.',
    response: canteenOpenOrdersCountSchema,
  })
  @Get('open-count')
  async openCount(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenQuerySchema)) query: CanteenQuery,
  ): Promise<{ count: number }> {
    return {
      count: await this.count.execute(
        context,
        canteenAccessFrom(policy),
        query,
      ),
    };
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary:
      'Faz um pedido: itens com o preço do cardápio de agora e quem compra. Exige o caixa de hoje aberto.',
    response: canteenOrderSchema,
  })
  @Post()
  addOrder(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(createCanteenOrderRequestSchema))
    body: CreateCanteenOrderRequest,
  ): Promise<CanteenOrderView> {
    return this.create.execute(context, canteenAccessFrom(policy), body);
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary:
      'Muda os itens e/ou quem compra num pedido aberto (itens que ficaram mantêm o preço guardado).',
    response: canteenOrderSchema,
  })
  @Put(':id')
  changeOrder(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateCanteenOrderRequestSchema))
    body: UpdateCanteenOrderRequest,
  ): Promise<CanteenOrderView> {
    return this.update.execute(context, canteenAccessFrom(policy), id, body);
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({ summary: 'Cancela um pedido aberto.', response: null })
  @Post(':id/cancel')
  @HttpCode(204)
  async cancelOrder(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    await this.cancel.execute(context, canteenAccessFrom(policy), id);
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary:
      'Recebe o pedido: vira venda no caixa aberto de hoje, com os preços guardados. Fiado só para membro.',
    description: 'Pedido já recebido (ou dois "Receber" ao mesmo tempo): 409.',
    response: canteenOrderReceivedSchema,
  })
  @Post(':id/receive')
  @HttpCode(200)
  receiveOrder(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(receiveCanteenOrderRequestSchema))
    body: ReceiveCanteenOrderRequest,
  ): Promise<{ saleId: string; totalCents: number }> {
    return this.receive.execute(context, canteenAccessFrom(policy), id, body);
  }
}
