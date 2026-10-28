import type { PermissionDefinition } from '../../shared/application/permission-definition.js';

/**
 * Permissões da EBD (ADR 0025, item 7). Valem por congregação. O Administrador as tem pelo curinga `*`. Fechar o domingo
 * e a consulta só do caixa entram com as fatias 2 e 3.
 */

/** Ver classes, alunos, professores e cargos. */
export const SUNDAY_SCHOOL_READ = 'sunday-school:read';

/** Cadastrar e alterar classes, alunos, matrículas, professores e mandatos. */
export const SUNDAY_SCHOOL_WRITE = 'sunday-school:write';

/** Para o catálogo de permissões (ADR 0019). */
export const SUNDAY_SCHOOL_PERMISSIONS: readonly PermissionDefinition[] = [
  {
    key: SUNDAY_SCHOOL_READ,
    description:
      'Ver as classes, os alunos, os professores e os cargos da EBD.',
  },
  {
    key: SUNDAY_SCHOOL_WRITE,
    description:
      'Cadastrar e alterar classes, alunos, matrículas, professores e cargos da EBD.',
  },
];
