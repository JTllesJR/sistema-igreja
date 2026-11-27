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
  type CanteenBuyerSearch,
  type CanteenBuyerView,
  type CanteenCustomerQuery,
  type CanteenCustomerView,
  type SaveCanteenCustomerRequest,
  canteenBuyerListSchema,
  canteenBuyerSearchSchema,
  canteenCustomerListSchema,
  canteenCustomerQuerySchema,
  canteenCustomerSchema,
  createCanteenCustomerRequestSchema,
  saveCanteenCustomerRequestSchema,
  type CreateCanteenCustomerRequest,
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
  CreateCustomerUseCase,
  DeleteCustomerUseCase,
  ListCustomersUseCase,
  SearchBuyersUseCase,
  UpdateCustomerUseCase,
} from '../../application/customers.use-cases.js';
import { CANTEEN_READ, CANTEEN_SELL } from '../../canteen.permissions.js';
import { canteenAccessFrom } from './canteen.controller.js';

const idPipe = new ZodValidationPipe(z.uuid());

/** Clientes da Cantina e a busca única de quem compra (ADR 0033). Dado pessoal: as leituras são auditadas. */
@Controller('canteen')
export class CanteenCustomersController {
  constructor(
    @Inject(ListCustomersUseCase)
    private readonly listCustomers: ListCustomersUseCase,
    @Inject(CreateCustomerUseCase)
    private readonly createCustomer: CreateCustomerUseCase,
    @Inject(UpdateCustomerUseCase)
    private readonly updateCustomer: UpdateCustomerUseCase,
    @Inject(DeleteCustomerUseCase)
    private readonly deleteCustomer: DeleteCustomerUseCase,
    @Inject(SearchBuyersUseCase)
    private readonly searchBuyers: SearchBuyersUseCase,
  ) {}

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'Os clientes da Cantina da congregação, em ordem de nome (até 100; auditada).',
    response: canteenCustomerListSchema,
  })
  @Get('customers')
  customers(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenCustomerQuerySchema))
    query: CanteenCustomerQuery,
  ): Promise<CanteenCustomerView[]> {
    return this.listCustomers.execute(
      context,
      canteenAccessFrom(policy),
      query,
    );
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary:
      'Cadastra um cliente da Cantina (só o nome é obrigatório; telefone com DDD).',
    response: canteenCustomerSchema,
  })
  @Post('customers')
  addCustomer(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(createCanteenCustomerRequestSchema))
    body: CreateCanteenCustomerRequest,
  ): Promise<CanteenCustomerView> {
    return this.createCustomer.execute(
      context,
      canteenAccessFrom(policy),
      body,
    );
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary: 'Altera o nome e o telefone de um cliente da Cantina.',
    response: canteenCustomerSchema,
  })
  @Put('customers/:id')
  changeCustomer(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(saveCanteenCustomerRequestSchema))
    body: SaveCanteenCustomerRequest,
  ): Promise<CanteenCustomerView> {
    return this.updateCustomer.execute(
      context,
      canteenAccessFrom(policy),
      id,
      body,
    );
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary:
      'Apaga um cliente da Cantina (LGPD: a pessoa pode pedir para sair).',
    response: null,
  })
  @Delete('customers/:id')
  @HttpCode(204)
  async removeCustomer(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    await this.deleteCustomer.execute(context, canteenAccessFrom(policy), id);
  }

  @RequirePermission(CANTEEN_SELL)
  @ApiDoc({
    summary:
      'Busca única de quem compra: membros e clientes da Cantina (auditada).',
    description:
      'Membros primeiro, depois clientes; até 20 de cada. A busca tem de 2 a 100 caracteres.',
    response: canteenBuyerListSchema,
  })
  @Get('buyers')
  buyers(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenBuyerSearchSchema))
    query: CanteenBuyerSearch,
  ): Promise<CanteenBuyerView[]> {
    return this.searchBuyers.execute(context, canteenAccessFrom(policy), query);
  }
}
