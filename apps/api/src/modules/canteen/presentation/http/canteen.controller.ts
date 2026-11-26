import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type CanteenCongregation,
  type CanteenQuery,
  type CanteenCategoryView,
  type CreateCanteenCategoryRequest,
  type UpdateCanteenCategoryRequest,
  canteenCategoryListSchema,
  canteenCategorySchema,
  createCanteenCategoryRequestSchema,
  updateCanteenCategoryRequestSchema,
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
import { ValidationError } from '../../../../shared/domain/domain-error.js';
import { MAX_IMAGE_BYTES } from '../../../../shared/domain/image.js';
// Só a API pública do módulo `identity-access` (ADR 0001).
import {
  type AccessPolicy,
  CurrentPolicy,
  Permission,
} from '../../../identity-access/index.js';
import {
  CreateCategoryUseCase,
  CreateProductUseCase,
  CreateSupplyUseCase,
  DeleteCategoryUseCase,
  GetProductPhotoUseCase,
  GetStockUseCase,
  ListCategoriesUseCase,
  RemoveProductPhotoUseCase,
  SetProductPhotoUseCase,
  UpdateCategoryUseCase,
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
    @Inject(ListCategoriesUseCase)
    private readonly listCategories: ListCategoriesUseCase,
    @Inject(CreateCategoryUseCase)
    private readonly createCategory: CreateCategoryUseCase,
    @Inject(UpdateCategoryUseCase)
    private readonly updateCategory: UpdateCategoryUseCase,
    @Inject(DeleteCategoryUseCase)
    private readonly deleteCategory: DeleteCategoryUseCase,
    @Inject(SetProductPhotoUseCase)
    private readonly setProductPhoto: SetProductPhotoUseCase,
    @Inject(RemoveProductPhotoUseCase)
    private readonly removeProductPhoto: RemoveProductPhotoUseCase,
    @Inject(GetProductPhotoUseCase)
    private readonly getProductPhoto: GetProductPhotoUseCase,
  ) {}

  // --- Categorias (ADR 0033) -----------------------------------------------------------------------------------------

  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary:
      'As categorias do cardápio, na ordem das abas, com quantos produtos cada uma tem.',
    response: canteenCategoryListSchema,
  })
  @Get('categories')
  categories(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(canteenQuerySchema)) query: CanteenQuery,
  ): Promise<CanteenCategoryView[]> {
    return this.listCategories.execute(
      context,
      canteenAccessFrom(policy),
      query,
    );
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary:
      'Cria uma categoria (entra no fim das abas). Nome repetido na congregação, sem caixa nem acento: 409.',
    response: canteenCategorySchema,
  })
  @Post('categories')
  addCategory(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(createCanteenCategoryRequestSchema))
    body: CreateCanteenCategoryRequest,
  ): Promise<CanteenCategoryView> {
    return this.createCategory.execute(
      context,
      canteenAccessFrom(policy),
      body,
    );
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Renomeia ou muda a posição de uma categoria.',
    response: null,
  })
  @Patch('categories/:id')
  @HttpCode(204)
  async changeCategory(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateCanteenCategoryRequestSchema))
    body: UpdateCanteenCategoryRequest,
  ): Promise<void> {
    await this.updateCategory.execute(
      context,
      canteenAccessFrom(policy),
      id,
      body,
    );
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Apaga uma categoria vazia.',
    description:
      'Com produtos dentro, 409 com quantos são: tire-os da categoria antes.',
    response: null,
  })
  @Delete('categories/:id')
  @HttpCode(204)
  async removeCategory(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    await this.deleteCategory.execute(context, canteenAccessFrom(policy), id);
  }

  // --- Foto do produto (ADR 0033; mesmo formato da foto de perfil, ADR 0029) ------------------------------------------

  // multipart/form-data, campo `photo`. O multer guarda em memória e corta em 2 MB (413); o tipo de verdade é conferido
  // pelo domínio na assinatura dos bytes.
  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Põe ou troca a foto de um produto.',
    description:
      'Corpo multipart/form-data com o arquivo no campo `photo`: JPEG, PNG ou WebP (pelos bytes), até 2 MB. A foto anterior é apagada.',
    response: productSchema,
  })
  @Put('products/:id/photo')
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0, parts: 1 },
    }),
  )
  replaceProductPhoto(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ): Promise<ProductView> {
    if (!file) throw new ValidationError('photo', 'Escolha uma foto.');
    return this.setProductPhoto.execute(
      context,
      canteenAccessFrom(policy),
      id,
      new Uint8Array(file.buffer),
    );
  }

  @RequirePermission(CANTEEN_MANAGE)
  @ApiDoc({
    summary: 'Tira a foto de um produto (volta às iniciais).',
    response: productSchema,
  })
  @Delete('products/:id/photo')
  @HttpCode(200)
  dropProductPhoto(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<ProductView> {
    return this.removeProductPhoto.execute(
      context,
      canteenAccessFrom(policy),
      id,
    );
  }

  // `no-cache`: o navegador pode guardar, mas confere antes de reusar (a tela usa o `photoId` como chave).
  @RequirePermission(CANTEEN_READ)
  @ApiDoc({
    summary: 'Devolve a foto de um produto.',
    description:
      'Os bytes da imagem. 404 se o produto não tem foto, é de outra igreja ou de congregação que você não vê.',
    response: z.string().meta({ format: 'binary' }),
    contentType: 'image/*',
  })
  @Get('products/:id/photo')
  @Header('Cache-Control', 'private, no-cache')
  async productPhoto(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<StreamableFile> {
    const photo = await this.getProductPhoto.execute(
      context,
      canteenAccessFrom(policy),
      id,
    );
    return new StreamableFile(photo.bytes, { type: photo.contentType });
  }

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
