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
  type CanteenCongregation,
  type CanteenQuery,
  type CreateProductRequest,
  type CreateSupplyRequest,
  type ProductView,
  type RecordMovementRequest,
  type StockView,
  type UpdateProductRequest,
  type UpdateSupplyRequest,
  canteenCongregationListSchema,
  canteenCreatedSchema,
  canteenQuerySchema,
  createProductRequestSchema,
  createSupplyRequestSchema,
  productListSchema,
  productSchema,
  recordMovementRequestSchema,
  stockSchema,
  updateProductRequestSchema,
  updateSupplyRequestSchema,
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
  Permission,
} from '../../../identity-access/index.js';
import {
  CreateProductUseCase,
  CreateSupplyUseCase,
  GetStockUseCase,
  ListCanteenCongregationsUseCase,
  ListProductsUseCase,
  RecordMovementUseCase,
  RemoveMovementUseCase,
  UpdateProductUseCase,
  UpdateSupplyUseCase,
} from '../../application/catalog.use-cases.js';
import type { CanteenAccess } from '../../application/ports.js';
import {
  CANTEEN_CASH_READ,
  CANTEEN_MANAGE,
  CANTEEN_READ,
  CANTEEN_SELL,
} from '../../canteen.permissions.js';

const idPipe = new ZodValidationPipe(z.uuid());
const read = Permission.of(CANTEEN_READ);
const manage = Permission.of(CANTEEN_MANAGE);
const sell = Permission.of(CANTEEN_SELL);
const cashRead = Permission.of(CANTEEN_CASH_READ);

/** Traduz a política do usuário (do `identity-access`) para o que os casos de uso da Cantina precisam saber. */
export function canteenAccessFrom(policy: AccessPolicy): CanteenAccess {
  return {
    readableCongregations() {
      const scope = policy.scopeFor(read);
      return scope.kind === 'ORGANIZATION'
        ? null
        : scope.kind === 'CONGREGATIONS'
          ? scope.congregationIds
          : [];
    },
    canRead: (congregationId) => policy.can(read, congregationId),
    canManage: (congregationId) => policy.can(manage, congregationId),
    canSell: (congregationId) => policy.can(sell, congregationId),
    canReadCash: (congregationId) => policy.can(cashRead, congregationId),
  };
}

/** Adaptador HTTP da Cantina (ADR 0027): cardápio, insumos e estoque. A igreja vem do token; o escopo, da política. */
@Controller('canteen')
export class CanteenController {
  constructor(
    @Inject(ListCanteenCongregationsUseCase)
    private readonly listCongregations: ListCanteenCongregationsUseCase,
    @Inject(ListProductsUseCase)
    private readonly listProducts: ListProductsUseCase,
    @Inject(CreateProductUseCase)
    private readonly createProduct: CreateProductUseCase,
    @Inject(UpdateProductUseCase)
    private readonly updateProduct: UpdateProductUseCase,
    @Inject(GetStockUseCase) private readonly getStock: GetStockUseCase,
    @Inject(CreateSupplyUseCase)
    private readonly createSupply: CreateSupplyUseCase,
    @Inject(UpdateSupplyUseCase)
    private readonly updateSupply: UpdateSupplyUseCase,
    @Inject(RecordMovementUseCase)
    private readonly recordMovement: RecordMovementUseCase,
    @Inject(RemoveMovementUseCase)
    private readonly removeMovement: RemoveMovementUseCase,
  ) {}

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'As congregações em que o usuário vê a Cantina, com o nome (sem exigir organization:read).',
    response: canteenCongregationListSchema,
  })
  @Get('congregations')
  congregations(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
  ): Promise<CanteenCongregation[]> {
    return this.listCongregations.execute(context, canteenAccessFrom(policy));
  }

  @RequirePermission(CANTEEN_CASH_READ)
  @ApiDoc({
    summary:
      'As congregações cujo caixa da Cantina o usuário consulta (o Tesoureiro, sem ler a Cantina).',
    response: canteenCongregationListSchema,
  })
  @Get('cash/congregations')
  cashCongregations(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
  ): Promise<CanteenCongregation[]> {
    return this.listCongregations.execute(
      context,
      canteenAccessFrom(policy),
      'cash',
    );
  }

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary: 'O cardápio da congregação, em ordem de nome.',
    response: productListSchema,
  })
  @Get('products')
  products(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenQuerySchema)) query: CanteenQuery,
  ): Promise<ProductView[]> {
    return this.listProducts.execute(context, canteenAccessFrom(policy), query);
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Cadastra um produto no cardápio.',
    response: productSchema,
  })
  @Post('products')
  addProduct(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(createProductRequestSchema))
    body: CreateProductRequest,
  ): Promise<ProductView> {
    return this.createProduct.execute(context, canteenAccessFrom(policy), body);
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Altera nome e preço, ou desativa (some do caixa) um produto.',
    response: productSchema,
  })
  @Put('products/:id')
  changeProduct(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateProductRequestSchema))
    body: UpdateProductRequest,
  ): Promise<ProductView> {
    return this.updateProduct.execute(
      context,
      canteenAccessFrom(policy),
      id,
      body,
    );
  }

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'O estoque: insumos com saldo e alerta de mínimo, e os movimentos (os mais recentes primeiro).',
    response: stockSchema,
  })
  @Get('stock')
  stock(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenQuerySchema)) query: CanteenQuery,
  ): Promise<StockView> {
    return this.getStock.execute(context, canteenAccessFrom(policy), query);
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({ summary: 'Cadastra um insumo.', response: canteenCreatedSchema })
  @Post('supplies')
  addSupply(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(createSupplyRequestSchema))
    body: CreateSupplyRequest,
  ): Promise<{ id: string }> {
    return this.createSupply.execute(context, canteenAccessFrom(policy), body);
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({ summary: 'Altera ou desativa um insumo.', response: null })
  @Put('supplies/:id')
  @HttpCode(204)
  async changeSupply(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateSupplyRequestSchema))
    body: UpdateSupplyRequest,
  ): Promise<void> {
    await this.updateSupply.execute(
      context,
      canteenAccessFrom(policy),
      id,
      body,
    );
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Registra compra, consumo ou perda (com motivo) de um insumo.',
    description: 'Saída maior que o saldo é recusada (422).',
    response: canteenCreatedSchema,
  })
  @Post('stock/movements')
  addMovement(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(recordMovementRequestSchema))
    body: RecordMovementRequest,
  ): Promise<{ id: string }> {
    return this.recordMovement.execute(
      context,
      canteenAccessFrom(policy),
      body,
    );
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Desfaz um movimento de estoque lançado errado.',
    description: 'Recusa (422) se o estoque ficasse negativo.',
    response: null,
  })
  @Delete('stock/movements/:id')
  @HttpCode(204)
  async removeStockMovement(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    await this.removeMovement.execute(context, canteenAccessFrom(policy), id);
  }
}
