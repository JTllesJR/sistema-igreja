/**
 * API pública do módulo `sunday-school` (EBD, ADR 0025): a única porta de entrada para fora do módulo.
 *
 * - `SundaySchoolModule`: ligação no `AppModule`.
 * - `SUNDAY_SCHOOL_PERMISSIONS`: as permissões do módulo, para o catálogo (ADR 0019).
 */
export { SundaySchoolModule } from './sunday-school.module.js';
export {
  SUNDAY_SCHOOL_CASH_READ,
  SUNDAY_SCHOOL_CLOSE,
  SUNDAY_SCHOOL_PERMISSIONS,
  SUNDAY_SCHOOL_READ,
  SUNDAY_SCHOOL_WRITE,
} from './sunday-school.permissions.js';
