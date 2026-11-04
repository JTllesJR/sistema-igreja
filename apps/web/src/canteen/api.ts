import {
  canteenCongregationListSchema,
  canteenCreatedSchema,
  productListSchema,
  productSchema,
  stockSchema,
  type CanteenCongregation,
  type CreateProductRequest,
  type CreateSupplyRequest,
  type ProductView,
  type RecordMovementRequest,
  type StockView,
  type UpdateProductRequest,
  type UpdateSupplyRequest,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';
import { toQueryString } from '../members/api';

export interface CanteenApi {
  congregations(): Promise<CanteenCongregation[]>;
  products(congregationId: string): Promise<ProductView[]>;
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
    congregations: () =>
      api.request(
        '/canteen/congregations',
        { method: 'GET' },
        canteenCongregationListSchema,
      ),
    products: (congregationId) =>
      api.request(
        `/canteen/products${toQueryString({ congregationId })}`,
        { method: 'GET' },
        productListSchema,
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
  };
}
