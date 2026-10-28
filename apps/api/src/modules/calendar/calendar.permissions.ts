import type { PermissionDefinition } from '../../shared/application/permission-definition.js';

/**
 * Permissões da agenda (ADR 0024). Valem por congregação. A agenda não é dado sensível: ler não vai para a trilha;
 * mudar, sim. O Administrador as tem pelo curinga `*`.
 */

/** Ver a agenda (eventos e ocorrências) e os relatórios. */
export const CALENDAR_READ = 'calendar:read';

/** Cadastrar, alterar, cancelar uma ocorrência e excluir eventos. */
export const CALENDAR_WRITE = 'calendar:write';

/** Para o catálogo de permissões (ADR 0019). */
export const CALENDAR_PERMISSIONS: readonly PermissionDefinition[] = [
  {
    key: CALENDAR_READ,
    description: 'Ver a agenda de eventos e os relatórios.',
  },
  {
    key: CALENDAR_WRITE,
    description:
      'Cadastrar, alterar e excluir eventos da agenda, e mudar ou cancelar uma ocorrência.',
  },
];
