import type { PermissionDefinition } from '../../shared/application/permission-definition.js';

/**
 * Permissões da Cantina (ADR 0027, item 5). Valem por congregação. O Administrador as tem pelo curinga `*`. A consulta só
 * do caixa entra com a fatia 3.
 */

/** Ver o cardápio, o estoque e (depois) as vendas e os relatórios. */
export const CANTEEN_READ = 'canteen:read';

/** Cardápio, insumos e movimentos de estoque (e, depois, despesas e o fechamento do caixa). */
export const CANTEEN_MANAGE = 'canteen:manage';

/** Vender, cancelar venda (com motivo), receber fiado e cancelar recebimento. */
export const CANTEEN_SELL = 'canteen:sell';

/** Para o catálogo de permissões (ADR 0019). */
export const CANTEEN_PERMISSIONS: readonly PermissionDefinition[] = [
  {
    key: CANTEEN_READ,
    description: 'Ver o cardápio, o estoque e as vendas da Cantina.',
  },
  {
    key: CANTEEN_MANAGE,
    description:
      'Cuidar do cardápio, dos insumos, do estoque, da abertura do caixa e do limite do fiado da Cantina.',
  },
  {
    key: CANTEEN_SELL,
    description:
      'Vender no caixa da Cantina (à vista e fiado), receber fiado e cancelar com motivo.',
  },
];
