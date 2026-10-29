import type { PermissionDefinition } from '../../shared/application/permission-definition.js';

/**
 * Permissões da EBD (ADR 0025, item 7). Valem por congregação. O Administrador as tem pelo curinga `*`.
 */

/** Ver classes, alunos, professores e cargos. */
export const SUNDAY_SCHOOL_READ = 'sunday-school:read';

/** Cadastrar e alterar classes, alunos, matrículas, professores e mandatos. */
export const SUNDAY_SCHOOL_WRITE = 'sunday-school:write';

/** Fechar o domingo e REABRIR um fechado (com motivo): é o que o secretário da EBD faz (ADR 0025, item 4). */
export const SUNDAY_SCHOOL_CLOSE = 'sunday-school:close';

/**
 * Ver o caixa da EBD (saldo e extrato). Separada de `read` de propósito: o Tesoureiro a recebe SEM `read`, e assim vê o caixa
 * sem ver alunos nem frequência (ADR 0025, item 7). Os papéis da EBD têm as duas.
 */
export const SUNDAY_SCHOOL_CASH_READ = 'sunday-school:cash-read';

/** Para o catálogo de permissões (ADR 0019). */
export const SUNDAY_SCHOOL_PERMISSIONS: readonly PermissionDefinition[] = [
  {
    key: SUNDAY_SCHOOL_READ,
    description:
      'Ver as classes, os alunos, os professores e os cargos da EBD.',
  },
  {
    key: SUNDAY_SCHOOL_CASH_READ,
    description:
      'Consultar só o caixa da EBD (saldo e extrato), sem alunos nem frequência.',
  },
  {
    key: SUNDAY_SCHOOL_CLOSE,
    description:
      'Fechar o domingo da EBD e reabrir um domingo fechado, com motivo.',
  },
  {
    key: SUNDAY_SCHOOL_WRITE,
    description:
      'Cadastrar e alterar classes, alunos, matrículas, professores e cargos da EBD.',
  },
];
