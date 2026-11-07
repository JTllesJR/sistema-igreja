/**
 * API pública do módulo `canteen` (Cantina, ADR 0027): a única porta de entrada para fora do módulo.
 *
 * - `CanteenModule`: ligação no `AppModule`.
 * - `CANTEEN_PERMISSIONS`: as permissões do módulo, para o catálogo (ADR 0019).
 */
export { CanteenModule } from './canteen.module.js';
export {
  CANTEEN_CASH_READ,
  CANTEEN_MANAGE,
  CANTEEN_PERMISSIONS,
  CANTEEN_READ,
  CANTEEN_SELL,
} from './canteen.permissions.js';
