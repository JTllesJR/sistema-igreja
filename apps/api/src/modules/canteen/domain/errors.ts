import { DomainError } from '../../../shared/domain/domain-error.js';

/** Inexistente, de outra igreja ou de congregação que o usuário não vê: a mesma resposta (ADR 0003). */
export class ProductNotFoundError extends DomainError {
  constructor() {
    super('canteen.product_not_found', 'Produto não encontrado.');
  }
}

export class CategoryNotFoundError extends DomainError {
  constructor() {
    super('canteen.category_not_found', 'Categoria não encontrada.');
  }
}

/** Apagar categoria com produtos deixaria produtos apontando para o nada: a pessoa tira os produtos antes. */
export class CategoryInUseError extends DomainError {
  constructor(readonly count: number) {
    super(
      'canteen.category_in_use',
      `${count} ${count === 1 ? 'produto usa' : 'produtos usam'} esta categoria. Tire-os dela antes de apagar.`,
    );
  }
}

export class CustomerNotFoundError extends DomainError {
  constructor() {
    super('canteen.customer_not_found', 'Cliente não encontrado.');
  }
}

export class OrderNotFoundError extends DomainError {
  constructor() {
    super('canteen.order_not_found', 'Pedido não encontrado.');
  }
}

/** O pedido já virou venda (ou duas pessoas tocaram "Receber" ao mesmo tempo): não muda nem se recebe de novo. */
export class OrderAlreadyReceivedError extends DomainError {
  constructor() {
    super('canteen.order_already_received', 'Este pedido já foi recebido.');
  }
}

export class OrderCancelledError extends DomainError {
  constructor() {
    super('canteen.order_cancelled', 'Este pedido foi cancelado.');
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

export class CashSessionNotFoundError extends DomainError {
  constructor() {
    super('canteen.register_not_found', 'Caixa não encontrado.');
  }
}

/** Um caixa por congregação e por dia. */
export class CashSessionAlreadyOpenError extends DomainError {
  constructor() {
    super(
      'canteen.register_already_open',
      'O caixa deste dia já foi aberto nesta congregação.',
    );
  }
}

export class SaleNotFoundError extends DomainError {
  constructor() {
    super('canteen.sale_not_found', 'Venda não encontrada.');
  }
}

export class CreditPaymentNotFoundError extends DomainError {
  constructor() {
    super('canteen.payment_not_found', 'Recebimento não encontrado.');
  }
}

export class AlreadyCancelledError extends DomainError {
  constructor() {
    super('canteen.already_cancelled', 'Isto já foi cancelado.');
  }
}

/** Produto inativo ou de outra congregação: a venda não usa preço de fora do cardápio. */
export class ProductUnavailableError extends DomainError {
  constructor() {
    super(
      'canteen.product_unavailable',
      'Um dos produtos não está à venda nesta congregação.',
    );
  }
}

/** Fiado para quem não é membro desta igreja (ou foi anonimizado). */
export class MemberUnavailableError extends DomainError {
  constructor() {
    super(
      'canteen.member_unavailable',
      'Escolha um membro desta igreja para o fiado.',
    );
  }
}

/** A regra da igreja (dívida com mais de um mês) ou o limite em valor recusaram o fiado. A mensagem diz o porquê. */
export class CreditRefusedError extends DomainError {
  constructor(message: string) {
    super('canteen.credit_refused', message);
  }
}

export class PaymentExceedsDebtError extends DomainError {
  constructor() {
    super(
      'canteen.payment_exceeds_debt',
      'O valor recebido é maior do que a dívida do membro.',
    );
  }
}

/** Cancelar este fiado deixaria a dívida negativa: ele já foi pago. */
export class CreditAlreadyPaidError extends DomainError {
  constructor() {
    super(
      'canteen.credit_already_paid',
      'Este fiado já foi pago. Cancele o recebimento antes de cancelar a venda.',
    );
  }
}

/** O caixa já foi fechado: não aceita mais venda, cancelamento, recebimento nem movimento (ADR 0027, item 10). */
export class RegisterClosedError extends DomainError {
  constructor() {
    super(
      'canteen.register_closed',
      'Este caixa já foi fechado. Abra o caixa do dia para continuar.',
    );
  }
}

export class CashEntryNotFoundError extends DomainError {
  constructor() {
    super('canteen.cash_entry_not_found', 'Movimento do caixa não encontrado.');
  }
}

/** Estorno de estorno, ou segundo estorno do mesmo movimento. */
export class CashEntryNotReversibleError extends DomainError {
  constructor() {
    super(
      'canteen.cash_entry_not_reversible',
      'Este movimento já foi estornado (ou é um estorno).',
    );
  }
}
