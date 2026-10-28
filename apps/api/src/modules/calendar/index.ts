/**
 * API pública do módulo `calendar` (Agenda, ADR 0024): a única porta de entrada para fora do módulo.
 *
 * - `CalendarModule`: ligação no `AppModule`.
 * - `CALENDAR_PERMISSIONS`: as permissões do módulo, para o catálogo (ADR 0019).
 */
export { CalendarModule } from './calendar.module.js';
export {
  CALENDAR_PERMISSIONS,
  CALENDAR_READ,
  CALENDAR_WRITE,
} from './calendar.permissions.js';
