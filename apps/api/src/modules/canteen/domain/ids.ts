import type { Brand } from '../../../shared/domain/brand.js';
import { parseIdentifier } from '../../../shared/domain/identifiers.js';

export type ProductId = Brand<string, 'ProductId'>;
export const ProductId = {
  of: (value: string): ProductId => parseIdentifier<'ProductId'>(value),
};

export type CategoryId = Brand<string, 'CategoryId'>;
export const CategoryId = {
  of: (value: string): CategoryId => parseIdentifier<'CategoryId'>(value),
};

export type CustomerId = Brand<string, 'CustomerId'>;
export const CustomerId = {
  of: (value: string): CustomerId => parseIdentifier<'CustomerId'>(value),
};

export type OrderId = Brand<string, 'OrderId'>;
export const OrderId = {
  of: (value: string): OrderId => parseIdentifier<'OrderId'>(value),
};

export type SupplyId = Brand<string, 'SupplyId'>;
export const SupplyId = {
  of: (value: string): SupplyId => parseIdentifier<'SupplyId'>(value),
};

export type StockMovementId = Brand<string, 'StockMovementId'>;
export const StockMovementId = {
  of: (value: string): StockMovementId =>
    parseIdentifier<'StockMovementId'>(value),
};

export type CashSessionId = Brand<string, 'CashSessionId'>;
export const CashSessionId = {
  of: (value: string): CashSessionId => parseIdentifier<'CashSessionId'>(value),
};

export type SaleId = Brand<string, 'SaleId'>;
export const SaleId = {
  of: (value: string): SaleId => parseIdentifier<'SaleId'>(value),
};

export type CreditPaymentId = Brand<string, 'CreditPaymentId'>;
export const CreditPaymentId = {
  of: (value: string): CreditPaymentId =>
    parseIdentifier<'CreditPaymentId'>(value),
};

export type CashEntryId = Brand<string, 'CashEntryId'>;
export const CashEntryId = {
  of: (value: string): CashEntryId => parseIdentifier<'CashEntryId'>(value),
};
