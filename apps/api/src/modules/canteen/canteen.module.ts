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
  CreateProductUseCase,
  CreateSupplyUseCase,
  GetStockUseCase,
  ListCanteenCongregationsUseCase,
  ListProductsUseCase,
  RecordMovementUseCase,
  RemoveMovementUseCase,
  UpdateProductUseCase,
  UpdateSupplyUseCase,
} from './application/catalog.use-cases.js';
import type { CongregationDirectory } from './application/ports.js';
import type {
  ProductRepository,
  StockMovementRepository,
  SupplyRepository,
} from './domain/canteen.repositories.js';
import {
  PrismaProductRepository,
  PrismaStockMovementRepository,
  PrismaSupplyRepository,
} from './infrastructure/prisma-canteen.repositories.js';
import { CanteenController } from './presentation/http/canteen.controller.js';

const PRODUCTS = Symbol('CanteenProductRepository');
const SUPPLIES = Symbol('CanteenSupplyRepository');
const MOVEMENTS = Symbol('CanteenStockMovementRepository');
const DIRECTORY = Symbol('CanteenCongregationDirectory');
const IDS = Symbol('CanteenIdGenerator');

type Deps = {
  products: ProductRepository;
  supplies: SupplyRepository;
  movements: StockMovementRepository;
  directory: CongregationDirectory;
  ids: IdGenerator;
  audit: AuditLog;
};
const ALL = [PRODUCTS, SUPPLIES, MOVEMENTS, DIRECTORY, IDS, AUDIT_LOG];
/** Cada caso de uso recebe as dependências na ordem de `ALL` e pega as que usa (menos repetição que um provider por porta). */
const useCase = <T>(
  provide: abstract new (...args: never[]) => T,
  build: (d: Deps) => T,
) => ({
  provide,
  inject: ALL,
  useFactory: (
    products: ProductRepository,
    supplies: SupplyRepository,
    movements: StockMovementRepository,
    directory: CongregationDirectory,
    ids: IdGenerator,
    audit: AuditLog,
  ) => build({ products, supplies, movements, directory, ids, audit }),
});
const prismaRepository = <T>(
  provide: symbol,
  Repository: new (prisma: PrismaService) => T,
) => ({
  provide,
  useFactory: (prisma: PrismaService) => new Repository(prisma),
  inject: [PrismaService],
});

// Raiz de composição: os casos de uso não têm decorators do Nest (a camada application é pura).
@Module({
  imports: [DatabaseModule, OrganizationModule, AuditModule],
  controllers: [CanteenController],
  providers: [
    prismaRepository(PRODUCTS, PrismaProductRepository),
    prismaRepository(SUPPLIES, PrismaSupplyRepository),
    prismaRepository(MOVEMENTS, PrismaStockMovementRepository),
    {
      provide: DIRECTORY,
      // Adaptador para a API pública do `organization` (ADR 0001).
      useFactory: (queries: OrganizationQueries): CongregationDirectory => ({
        statusOf: async (organizationId, congregationId) =>
          (await queries.findCongregation(organizationId, congregationId))
            ?.status ?? null,
        list: (organizationId) => queries.listCongregations(organizationId),
      }),
      inject: [ORGANIZATION_QUERIES],
    },
    { provide: IDS, useFactory: () => new UuidV7IdGenerator() },
    useCase(
      ListCanteenCongregationsUseCase,
      (d) => new ListCanteenCongregationsUseCase(d.directory),
    ),
    useCase(ListProductsUseCase, (d) => new ListProductsUseCase(d.products)),
    useCase(
      CreateProductUseCase,
      (d) => new CreateProductUseCase(d.products, d.directory, d.ids, d.audit),
    ),
    useCase(
      UpdateProductUseCase,
      (d) => new UpdateProductUseCase(d.products, d.audit),
    ),
    useCase(
      GetStockUseCase,
      (d) => new GetStockUseCase(d.supplies, d.movements),
    ),
    useCase(
      CreateSupplyUseCase,
      (d) => new CreateSupplyUseCase(d.supplies, d.directory, d.ids, d.audit),
    ),
    useCase(
      UpdateSupplyUseCase,
      (d) => new UpdateSupplyUseCase(d.supplies, d.audit),
    ),
    useCase(
      RecordMovementUseCase,
      (d) => new RecordMovementUseCase(d.supplies, d.movements, d.ids, d.audit),
    ),
    useCase(
      RemoveMovementUseCase,
      (d) => new RemoveMovementUseCase(d.movements, d.audit),
    ),
  ],
})
export class CanteenModule {}
