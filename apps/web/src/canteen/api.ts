import {
  canteenCongregationListSchema,
  canteenCreatedSchema,
  closingSchema,
  registerHistorySchema,
  salesReportSchema,
  canteenMemberListSchema,
  debtorsSchema,
  memberCreditSchema,
  canteenCategoryListSchema,
  canteenCustomerListSchema,
  canteenBuyerListSchema,
  canteenOpenOrdersCountSchema,
  canteenOrderListSchema,
  canteenOrderReceivedSchema,
  canteenOrderSchema,
  type CanteenBuyerView,
  type CanteenOrderView,
  type CanteenOrdersQuery,
  type CreateCanteenOrderRequest,
  type ReceiveCanteenOrderRequest,
  type UpdateCanteenOrderRequest,
  canteenCustomerSchema,
  type CanteenCustomerView,
  type CreateCanteenCustomerRequest,
  type SaveCanteenCustomerRequest,
  canteenCategorySchema,
  productListSchema,
  productSchema,
  type CanteenCategoryView,
  type CreateCanteenCategoryRequest,
  type UpdateCanteenCategoryRequest,
  registerSchema,
  saleCreatedSchema,
  stockSchema,
  type CanteenCongregation,
  type CanteenPeriod,
  type CashEntryRequest,
  type CloseRegisterRequest,
  type ClosingView,
  type RegisterHistory,
  type SalesReport,
  type CreateProductRequest,
  type CreateSupplyRequest,
  type CreditLimitRequest,
  type DebtorsView,
  type MemberCreditView,
  type OpenRegisterRequest,
  type ProductView,
  type ReceivePaymentRequest,
  type RecordMovementRequest,
  type RegisterView,
  type SellRequest,
  type StockView,
  type UpdateProductRequest,
  type UpdateSupplyRequest,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';
import { toQueryString } from '../members/api';

export interface CanteenApi {
  /** `cash`: as congregações cujo caixa a pessoa consulta (o Tesoureiro, sem ler a Cantina). */
  congregations(which?: 'read' | 'cash'): Promise<CanteenCongregation[]>;
  products(congregationId: string): Promise<ProductView[]>;
  categories(congregationId: string): Promise<CanteenCategoryView[]>;
  customers(
    congregationId: string,
    search: string,
  ): Promise<CanteenCustomerView[]>;
  createCustomer(
    request: CreateCanteenCustomerRequest,
  ): Promise<CanteenCustomerView>;
  updateCustomer(
    id: string,
    request: SaveCanteenCustomerRequest,
  ): Promise<CanteenCustomerView>;
  deleteCustomer(id: string): Promise<void>;
  /** A busca única do pedido: membros e clientes da Cantina (ADR 0033). */
  buyers(congregationId: string, search: string): Promise<CanteenBuyerView[]>;
  orders(query: CanteenOrdersQuery): Promise<CanteenOrderView[]>;
  openOrders(congregationId: string): Promise<number>;
  createOrder(request: CreateCanteenOrderRequest): Promise<CanteenOrderView>;
  updateOrder(
    id: string,
    request: UpdateCanteenOrderRequest,
  ): Promise<CanteenOrderView>;
  cancelOrder(id: string): Promise<void>;
  receiveOrder(
    id: string,
    request: ReceiveCanteenOrderRequest,
  ): Promise<{ saleId: string; totalCents: number }>;
  createCategory(
    request: CreateCanteenCategoryRequest,
  ): Promise<CanteenCategoryView>;
  updateCategory(
    id: string,
    request: UpdateCanteenCategoryRequest,
  ): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  /** A foto do produto (ADR 0033), já recortada pela tela. */
  changeProductPhoto(id: string, photo: Blob): Promise<ProductView>;
  removeProductPhoto(id: string): Promise<ProductView>;
  productPhoto(id: string): Promise<Blob>;
  createProduct(request: CreateProductRequest): Promise<ProductView>;
  updateProduct(
    id: string,
    request: UpdateProductRequest,
  ): Promise<ProductView>;
  stock(congregationId: string): Promise<StockView>;
  createSupply(request: CreateSupplyRequest): Promise<{ id: string }>;
  updateSupply(id: string, request: UpdateSupplyRequest): Promise<void>;
  recordMovement(request: RecordMovementRequest): Promise<{ id: string }>;
  removeMovement(id: string): Promise<void>;
  register(congregationId: string, date: string): Promise<RegisterView>;
  openRegister(request: OpenRegisterRequest): Promise<{ id: string }>;
  sell(request: SellRequest): Promise<{ id: string; totalCents: number }>;
  cancelSale(id: string, reason: string): Promise<void>;
  searchMembers(
    congregationId: string,
    search: string,
  ): Promise<{ id: string; fullName: string }[]>;
  debtors(congregationId: string): Promise<DebtorsView>;
  memberCredit(
    congregationId: string,
    memberId: string,
  ): Promise<MemberCreditView>;
  receivePayment(request: ReceivePaymentRequest): Promise<{ id: string }>;
  cancelPayment(id: string, reason: string): Promise<void>;
  setCreditLimit(request: CreditLimitRequest): Promise<void>;
  recordCashEntry(request: CashEntryRequest): Promise<{ id: string }>;
  reverseCashEntry(id: string, reason: string): Promise<{ id: string }>;
  closeRegister(
    sessionId: string,
    request: CloseRegisterRequest,
  ): Promise<ClosingView>;
  registers(period: CanteenPeriod): Promise<RegisterHistory>;
  salesReport(period: CanteenPeriod): Promise<SalesReport>;
}

export function createCanteenApi(api: AuthorizedApi): CanteenApi {
  const one = (kind: string, id: string) =>
    `/canteen/${kind}/${encodeURIComponent(id)}`;
  const send = (url: string, method: string, body?: unknown) =>
    api.request<void>(
      url,
      body === undefined ? { method } : { method, body },
      null,
    );

  return {
    congregations: (which = 'read') =>
      api.request(
        which === 'cash'
          ? '/canteen/cash/congregations'
          : '/canteen/congregations',
        { method: 'GET' },
        canteenCongregationListSchema,
      ),
    products: (congregationId) =>
      api.request(
        `/canteen/products${toQueryString({ congregationId })}`,
        { method: 'GET' },
        productListSchema,
      ),
    customers: (congregationId, search) =>
      api.request(
        `/canteen/customers${toQueryString({ congregationId, search: search || undefined })}`,
        { method: 'GET' },
        canteenCustomerListSchema,
      ),
    createCustomer: (request) =>
      api.request(
        '/canteen/customers',
        { method: 'POST', body: request },
        canteenCustomerSchema,
      ),
    updateCustomer: (id, request) =>
      api.request(
        one('customers', id),
        { method: 'PUT', body: request },
        canteenCustomerSchema,
      ),
    deleteCustomer: (id) => send(one('customers', id), 'DELETE'),
    buyers: (congregationId, search) =>
      api.request(
        `/canteen/buyers${toQueryString({ congregationId, search })}`,
        { method: 'GET' },
        canteenBuyerListSchema,
      ),
    orders: (query) =>
      api.request(
        `/canteen/orders${toQueryString(query)}`,
        { method: 'GET' },
        canteenOrderListSchema,
      ),
    openOrders: async (congregationId) =>
      (
        await api.request(
          `/canteen/orders/open-count${toQueryString({ congregationId })}`,
          { method: 'GET' },
          canteenOpenOrdersCountSchema,
        )
      ).count,
    createOrder: (request) =>
      api.request(
        '/canteen/orders',
        { method: 'POST', body: request },
        canteenOrderSchema,
      ),
    updateOrder: (id, request) =>
      api.request(
        one('orders', id),
        { method: 'PUT', body: request },
        canteenOrderSchema,
      ),
    cancelOrder: (id) => send(`${one('orders', id)}/cancel`, 'POST'),
    receiveOrder: (id, request) =>
      api.request(
        `${one('orders', id)}/receive`,
        { method: 'POST', body: request },
        canteenOrderReceivedSchema,
      ),
    categories: (congregationId) =>
      api.request(
        `/canteen/categories${toQueryString({ congregationId })}`,
        { method: 'GET' },
        canteenCategoryListSchema,
      ),
    createCategory: (request) =>
      api.request(
        '/canteen/categories',
        { method: 'POST', body: request },
        canteenCategorySchema,
      ),
    updateCategory: (id, request) =>
      send(one('categories', id), 'PATCH', request),
    deleteCategory: (id) => send(one('categories', id), 'DELETE'),
    changeProductPhoto: (id, photo) => {
      const form = new FormData();
      form.append('photo', photo, 'foto');
      return api.request(
        `${one('products', id)}/photo`,
        { method: 'PUT', body: form },
        productSchema,
      );
    },
    removeProductPhoto: (id) =>
      api.request(
        `${one('products', id)}/photo`,
        { method: 'DELETE' },
        productSchema,
      ),
    productPhoto: (id) =>
      api.request<Blob>(
        `${one('products', id)}/photo`,
        { method: 'GET', responseType: 'blob' },
        null,
      ),
    createProduct: (request) =>
      api.request(
        '/canteen/products',
        { method: 'POST', body: request },
        productSchema,
      ),
    updateProduct: (id, request) =>
      api.request(
        one('products', id),
        { method: 'PUT', body: request },
        productSchema,
      ),
    stock: (congregationId) =>
      api.request(
        `/canteen/stock${toQueryString({ congregationId })}`,
        { method: 'GET' },
        stockSchema,
      ),
    createSupply: (request) =>
      api.request(
        '/canteen/supplies',
        { method: 'POST', body: request },
        canteenCreatedSchema,
      ),
    updateSupply: (id, request) => send(one('supplies', id), 'PUT', request),
    recordMovement: (request) =>
      api.request(
        '/canteen/stock/movements',
        { method: 'POST', body: request },
        canteenCreatedSchema,
      ),
    removeMovement: (id) => send(one('stock/movements', id), 'DELETE'),
    register: (congregationId, date) =>
      api.request(
        `/canteen/register${toQueryString({ congregationId, date })}`,
        { method: 'GET' },
        registerSchema,
      ),
    openRegister: (request) =>
      api.request(
        '/canteen/register',
        { method: 'POST', body: request },
        canteenCreatedSchema,
      ),
    sell: (request) =>
      api.request(
        '/canteen/sales',
        { method: 'POST', body: request },
        saleCreatedSchema,
      ),
    cancelSale: (id, reason) =>
      send(`${one('sales', id)}/cancel`, 'POST', { reason }),
    searchMembers: (congregationId, search) =>
      api.request(
        `/canteen/members${toQueryString({ congregationId, search })}`,
        { method: 'GET' },
        canteenMemberListSchema,
      ),
    debtors: (congregationId) =>
      api.request(
        `/canteen/credit${toQueryString({ congregationId })}`,
        { method: 'GET' },
        debtorsSchema,
      ),
    memberCredit: (congregationId, memberId) =>
      api.request(
        `/canteen/credit/member${toQueryString({ congregationId, memberId })}`,
        { method: 'GET' },
        memberCreditSchema,
      ),
    receivePayment: (request) =>
      api.request(
        '/canteen/credit/payments',
        { method: 'POST', body: request },
        canteenCreatedSchema,
      ),
    cancelPayment: (id, reason) =>
      send(`${one('credit/payments', id)}/cancel`, 'POST', { reason }),
    setCreditLimit: (request) => send('/canteen/credit/limit', 'PUT', request),
    recordCashEntry: (request) =>
      api.request(
        '/canteen/cash-entries',
        { method: 'POST', body: request },
        canteenCreatedSchema,
      ),
    reverseCashEntry: (id, reason) =>
      api.request(
        `${one('cash-entries', id)}/reverse`,
        { method: 'POST', body: { reason } },
        canteenCreatedSchema,
      ),
    closeRegister: (sessionId, request) =>
      api.request(
        `${one('register', sessionId)}/close`,
        { method: 'POST', body: request },
        closingSchema,
      ),
    registers: (period) =>
      api.request(
        `/canteen/registers${toQueryString(period)}`,
        { method: 'GET' },
        registerHistorySchema,
      ),
    salesReport: (period) =>
      api.request(
        `/canteen/reports/sales${toQueryString(period)}`,
        { method: 'GET' },
        salesReportSchema,
      ),
  };
}
