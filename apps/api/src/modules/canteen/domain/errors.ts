import { DomainError } from '../../../shared/domain/domain-error.js';

/** Inexistente, de outra igreja ou de congregação que o usuário não vê: a mesma resposta (ADR 0003). */
export class ProductNotFoundError extends DomainError {
  constructor() {
    super('canteen.product_not_found', 'Produto não encontrado.');
  }
}

export class SupplyNotFoundError extends DomainError {
  constructor() {
    super('canteen.supply_not_found', 'Insumo não encontrado.');
  }
}

export class StockMovementNotFoundError extends DomainError {
  constructor() {
    super('canteen.movement_not_found', 'Movimento de estoque não encontrado.');
  }
}

export class CanteenAccessDeniedError extends DomainError {
  constructor() {
    super(
      'canteen.access_denied',
      'Você não tem permissão para mexer na Cantina desta congregação.',
    );
  }
}

export class CongregationUnavailableError extends DomainError {
  constructor() {
    super(
      'canteen.congregation_unavailable',
      'Escolha uma congregação ativa desta igreja.',
    );
  }
}

/** Nome repetido (sem caixa nem acento) no cardápio ou nos insumos da congregação. */
export class NameInUseError extends DomainError {
  constructor() {
    super(
      'canteen.name_in_use',
      'Já existe um item com este nome na Cantina desta congregação.',
    );
  }
}

/** A saída (ou desfazer uma entrada) deixaria o estoque do insumo negativo. */
export class InsufficientStockError extends DomainError {
  constructor() {
    super(
      'canteen.insufficient_stock',
      'Não há estoque suficiente deste insumo.',
    );
  }
}
