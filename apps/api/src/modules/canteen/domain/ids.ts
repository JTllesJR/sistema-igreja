import type { Brand } from '../../../shared/domain/brand.js';
import { parseIdentifier } from '../../../shared/domain/identifiers.js';

export type ProductId = Brand<string, 'ProductId'>;
export const ProductId = {
  of: (value: string): ProductId => parseIdentifier<'ProductId'>(value),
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
