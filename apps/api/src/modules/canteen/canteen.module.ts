import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module.js';
import { PrismaService } from '../../platform/database/prisma.service.js';
import type { AuditLog } from '../../shared/application/audit-log.js';
import type { Clock } from '../../shared/application/clock.js';
import type { IdGenerator } from '../../shared/application/id-generator.js';
import { SystemClock } from '../../shared/infrastructure/system-clock.js';
import { UuidV7IdGenerator } from '../../shared/infrastructure/uuid-v7-id-generator.js';
import type { FileStorage } from '../../shared/application/file-storage.js';
import { AUDIT_LOG, AuditModule } from '../audit/index.js';
import { FILE_STORAGE, FilesModule } from '../files/index.js';
import { MEMBER_QUERIES, MembersModule } from '../members/index.js';
import type { MemberQueries } from '../members/index.js';
import {
  ORGANIZATION_QUERIES,
  OrganizationModule,
} from '../organization/index.js';
import type { OrganizationQueries } from '../organization/index.js';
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
} from './application/catalog.use-cases.js';
import {
  CloseRegisterUseCase,
  GetSalesReportUseCase,
  ListRegistersUseCase,
  RecordCashEntryUseCase,
  ReverseCashEntryUseCase,
} from './application/cash.use-cases.js';
import type {
  CongregationDirectory,
  MemberDirectory,
} from './application/ports.js';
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
} from './application/sales.use-cases.js';
import type {
  CashEntryRepository,
  CategoryRepository,
  CustomerRepository,
  OrderRepository,
  CashSessionRepository,
  CreditLimitRepository,
  CreditPaymentRepository,
  ProductRepository,
  SaleRepository,
  StockMovementRepository,
  SupplyRepository,
} from './domain/canteen.repositories.js';
import {
  PrismaCategoryRepository,
  PrismaCustomerRepository,
  PrismaProductRepository,
  PrismaStockMovementRepository,
  PrismaSupplyRepository,
} from './infrastructure/prisma-canteen.repositories.js';
import {
  PrismaCashEntryRepository,
  PrismaCashSessionRepository,
  PrismaCreditLimitRepository,
  PrismaCreditPaymentRepository,
  PrismaOrderRepository,
  PrismaSaleRepository,
} from './infrastructure/prisma-sales.repositories.js';
import { CanteenCashController } from './presentation/http/canteen-cash.controller.js';
import { CanteenSalesController } from './presentation/http/canteen-sales.controller.js';
import {
  CreateCustomerUseCase,
  DeleteCustomerUseCase,
  ListCustomersUseCase,
  SearchBuyersUseCase,
  UpdateCustomerUseCase,
} from './application/customers.use-cases.js';
import {
  CancelOrderUseCase,
  CountOpenOrdersUseCase,
  CreateOrderUseCase,
  ListOrdersUseCase,
  ReceiveOrderUseCase,
  UpdateOrderUseCase,
} from './application/orders.use-cases.js';
import { CanteenCustomersController } from './presentation/http/canteen-customers.controller.js';
import { CanteenOrdersController } from './presentation/http/canteen-orders.controller.js';
import { CanteenController } from './presentation/http/canteen.controller.js';

const PRODUCTS = Symbol('CanteenProductRepository');
const CATEGORIES = Symbol('CanteenCategoryRepository');
const CUSTOMERS = Symbol('CanteenCustomerRepository');
const ORDERS = Symbol('CanteenOrderRepository');
const SUPPLIES = Symbol('CanteenSupplyRepository');
const MOVEMENTS = Symbol('CanteenStockMovementRepository');
const SESSIONS = Symbol('CanteenCashSessionRepository');
const SALES = Symbol('CanteenSaleRepository');
const PAYMENTS = Symbol('CanteenCreditPaymentRepository');
const LIMITS = Symbol('CanteenCreditLimitRepository');
const ENTRIES = Symbol('CanteenCashEntryRepository');
const DIRECTORY = Symbol('CanteenCongregationDirectory');
const MEMBERS = Symbol('CanteenMemberDirectory');
const IDS = Symbol('CanteenIdGenerator');
const CLOCK = Symbol('CanteenClock');

type Deps = {
  products: ProductRepository;
  categories: CategoryRepository;
  customers: CustomerRepository;
  orders: OrderRepository;
  files: FileStorage;
  supplies: SupplyRepository;
  movements: StockMovementRepository;
  sessions: CashSessionRepository;
  sales: SaleRepository;
  payments: CreditPaymentRepository;
  limits: CreditLimitRepository;
  entries: CashEntryRepository;
  directory: CongregationDirectory;
  members: MemberDirectory;
  ids: IdGenerator;
  clock: Clock;
  audit: AuditLog;
};
const ALL = [
  PRODUCTS,
  CATEGORIES,
  CUSTOMERS,
  ORDERS,
  FILE_STORAGE,
  SUPPLIES,
  MOVEMENTS,
  SESSIONS,
  SALES,
  PAYMENTS,
  LIMITS,
  ENTRIES,
  DIRECTORY,
  MEMBERS,
  IDS,
  CLOCK,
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
    products: ProductRepository,
    categories: CategoryRepository,
    customers: CustomerRepository,
    orders: OrderRepository,
    files: FileStorage,
    supplies: SupplyRepository,
    movements: StockMovementRepository,
    sessions: CashSessionRepository,
    sales: SaleRepository,
    payments: CreditPaymentRepository,
    limits: CreditLimitRepository,
    entries: CashEntryRepository,
    directory: CongregationDirectory,
    members: MemberDirectory,
    ids: IdGenerator,
    clock: Clock,
    audit: AuditLog,
  ) =>
    build({
      products,
      categories,
      customers,
      orders,
      files,
      supplies,
      movements,
      sessions,
      sales,
      payments,
      limits,
      entries,
      directory,
      members,
      ids,
      clock,
      audit,
    }),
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
  imports: [
    DatabaseModule,
    OrganizationModule,
    MembersModule,
    AuditModule,
    FilesModule,
  ],
  controllers: [
    CanteenController,
    CanteenCustomersController,
    CanteenOrdersController,
    CanteenSalesController,
    CanteenCashController,
  ],
  providers: [
    prismaRepository(PRODUCTS, PrismaProductRepository),
    prismaRepository(CATEGORIES, PrismaCategoryRepository),
    prismaRepository(CUSTOMERS, PrismaCustomerRepository),
    prismaRepository(ORDERS, PrismaOrderRepository),
    prismaRepository(SUPPLIES, PrismaSupplyRepository),
    prismaRepository(MOVEMENTS, PrismaStockMovementRepository),
    prismaRepository(SESSIONS, PrismaCashSessionRepository),
    prismaRepository(SALES, PrismaSaleRepository),
    prismaRepository(PAYMENTS, PrismaCreditPaymentRepository),
    prismaRepository(LIMITS, PrismaCreditLimitRepository),
    prismaRepository(ENTRIES, PrismaCashEntryRepository),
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
    {
      provide: MEMBERS,
      // A consulta mínima do `members` (a mesma do `finance` e da EBD, ADR 0015).
      useFactory: (queries: MemberQueries): MemberDirectory => ({
        findMany: (organizationId, ids) =>
          queries.findMany(organizationId, ids),
        search: (organizationId, criteria) =>
          queries.search(organizationId, criteria),
      }),
      inject: [MEMBER_QUERIES],
    },
    { provide: IDS, useFactory: () => new UuidV7IdGenerator() },
    { provide: CLOCK, useFactory: () => new SystemClock() },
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
      (d) => new UpdateProductUseCase(d.products, d.categories, d.audit),
    ),
    useCase(CreateOrderUseCase, (d) => new CreateOrderUseCase(d)),
    useCase(UpdateOrderUseCase, (d) => new UpdateOrderUseCase(d)),
    useCase(CancelOrderUseCase, (d) => new CancelOrderUseCase(d)),
    useCase(ReceiveOrderUseCase, (d) => new ReceiveOrderUseCase(d)),
    useCase(ListOrdersUseCase, (d) => new ListOrdersUseCase(d)),
    useCase(CountOpenOrdersUseCase, (d) => new CountOpenOrdersUseCase(d)),
    useCase(
      ListCustomersUseCase,
      (d) => new ListCustomersUseCase(d.customers, d.audit),
    ),
    useCase(
      CreateCustomerUseCase,
      (d) =>
        new CreateCustomerUseCase(d.customers, d.directory, d.ids, d.audit),
    ),
    useCase(
      UpdateCustomerUseCase,
      (d) => new UpdateCustomerUseCase(d.customers, d.audit),
    ),
    useCase(
      DeleteCustomerUseCase,
      (d) => new DeleteCustomerUseCase(d.customers, d.orders, d.audit),
    ),
    useCase(
      SearchBuyersUseCase,
      (d) => new SearchBuyersUseCase(d.customers, d.members, d.audit),
    ),
    useCase(
      ListCategoriesUseCase,
      (d) => new ListCategoriesUseCase(d.categories, d.products),
    ),
    useCase(
      CreateCategoryUseCase,
      (d) =>
        new CreateCategoryUseCase(d.categories, d.directory, d.ids, d.audit),
    ),
    useCase(
      UpdateCategoryUseCase,
      (d) => new UpdateCategoryUseCase(d.categories, d.audit),
    ),
    useCase(
      DeleteCategoryUseCase,
      (d) => new DeleteCategoryUseCase(d.categories, d.products, d.audit),
    ),
    useCase(
      SetProductPhotoUseCase,
      (d) => new SetProductPhotoUseCase(d.products, d.files, d.ids, d.audit),
    ),
    useCase(
      RemoveProductPhotoUseCase,
      (d) => new RemoveProductPhotoUseCase(d.products, d.files, d.audit),
    ),
    useCase(
      GetProductPhotoUseCase,
      (d) => new GetProductPhotoUseCase(d.products, d.files),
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
    useCase(
      GetRegisterUseCase,
      (d) =>
        new GetRegisterUseCase(
          d.sessions,
          d.sales,
          d.payments,
          d.entries,
          d.members,
          d.audit,
        ),
    ),
    useCase(
      OpenRegisterUseCase,
      (d) =>
        new OpenRegisterUseCase(
          d.sessions,
          d.directory,
          d.ids,
          d.clock,
          d.audit,
        ),
    ),
    useCase(
      SellUseCase,
      (d) =>
        new SellUseCase(
          d.sessions,
          d.sales,
          d.payments,
          d.products,
          d.limits,
          d.members,
          d.ids,
          d.clock,
          d.audit,
        ),
    ),
    useCase(
      CancelSaleUseCase,
      (d) =>
        new CancelSaleUseCase(
          d.sessions,
          d.sales,
          d.payments,
          d.clock,
          d.audit,
        ),
    ),
    useCase(
      SearchCanteenMembersUseCase,
      (d) => new SearchCanteenMembersUseCase(d.members, d.audit),
    ),
    useCase(
      ListDebtorsUseCase,
      (d) =>
        new ListDebtorsUseCase(
          d.sales,
          d.payments,
          d.limits,
          d.members,
          d.audit,
        ),
    ),
    useCase(
      GetMemberCreditUseCase,
      (d) =>
        new GetMemberCreditUseCase(
          d.sales,
          d.payments,
          d.limits,
          d.members,
          d.audit,
        ),
    ),
    useCase(
      ReceivePaymentUseCase,
      (d) =>
        new ReceivePaymentUseCase(
          d.sessions,
          d.sales,
          d.payments,
          d.ids,
          d.clock,
          d.audit,
        ),
    ),
    useCase(
      CancelPaymentUseCase,
      (d) => new CancelPaymentUseCase(d.sessions, d.payments, d.clock, d.audit),
    ),
    useCase(
      SetCreditLimitUseCase,
      (d) => new SetCreditLimitUseCase(d.limits, d.directory, d.audit),
    ),
    useCase(
      RecordCashEntryUseCase,
      (d) =>
        new RecordCashEntryUseCase(
          d.sessions,
          d.entries,
          d.ids,
          d.clock,
          d.audit,
        ),
    ),
    useCase(
      ReverseCashEntryUseCase,
      (d) =>
        new ReverseCashEntryUseCase(
          d.sessions,
          d.entries,
          d.ids,
          d.clock,
          d.audit,
        ),
    ),
    useCase(
      CloseRegisterUseCase,
      (d) =>
        new CloseRegisterUseCase(
          d.sessions,
          d.sales,
          d.payments,
          d.entries,
          d.clock,
          d.audit,
        ),
    ),
    useCase(
      ListRegistersUseCase,
      (d) =>
        new ListRegistersUseCase(d.sessions, d.sales, d.payments, d.entries),
    ),
    useCase(
      GetSalesReportUseCase,
      (d) => new GetSalesReportUseCase(d.sales, d.products),
    ),
  ],
})
export class CanteenModule {}
