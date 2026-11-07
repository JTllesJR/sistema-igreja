import type { PermissionDefinition } from '../../shared/application/permission-definition.js';

/**
 * Permissões da Cantina (ADR 0027, item 5). Valem por congregação. O Administrador as tem pelo curinga `*`.
 */

/** Ver o cardápio, o estoque, o caixa, quem deve e os relatórios. */
export const CANTEEN_READ = 'canteen:read';

/** Cardápio, insumos e estoque, abrir e fechar o caixa, despesas e o limite do fiado. */
export const CANTEEN_MANAGE = 'canteen:manage';

/** Vender, cancelar venda (com motivo), receber fiado e cancelar recebimento. */
export const CANTEEN_SELL = 'canteen:sell';

/** Só o histórico dos caixas (totais, movimentos e fechamento), sem nomes nem quem deve: a consulta do Tesoureiro. */
export const CANTEEN_CASH_READ = 'canteen:cash-read';

/** Para o catálogo de permissões (ADR 0019). */
export const CANTEEN_PERMISSIONS: readonly PermissionDefinition[] = [
  {
    key: CANTEEN_READ,
    description: 'Ver o cardápio, o estoque e as vendas da Cantina.',
  },
  {
    key: CANTEEN_MANAGE,
    description:
      'Cuidar do cardápio, dos insumos e do estoque, abrir e fechar o caixa, lançar despesas e definir o limite do fiado da Cantina.',
  },
  {
    key: CANTEEN_SELL,
    description:
      'Vender no caixa da Cantina (à vista e fiado), receber fiado e cancelar com motivo.',
  },
  {
    key: CANTEEN_CASH_READ,
    description:
      'Consultar o histórico dos caixas da Cantina (totais, sangrias, despesas e fechamentos), sem quem deve.',
  },
];
