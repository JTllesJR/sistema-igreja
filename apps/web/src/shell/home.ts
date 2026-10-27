import type { CurrentUser } from '@igreja/contracts';
import { hasPermission, hasPermissionAnywhere } from '../auth/permissions';

/** Os blocos possíveis da tela inicial, na ordem em que aparecem. */
export type HomeBlock =
  'approvals' | 'finance' | 'my-requests' | 'members' | 'admin';

/**
 * A tela inicial é a SOMA dos blocos que as permissões alcançam, não "a tela do papel X" (plano-front-end.md, seção 3):
 * quem tem vários papéis vê tudo o que pode, sem regra de qual papel vence, e um papel personalizado (ADR 0019) funciona
 * sem o código conhecer o nome dele. A fila vem primeiro porque pede ação. A regra de cada bloco é a mesma que a API exige.
 */
export function homeBlocksFor(
  user: CurrentUser,
  headquartersId: string | null,
): HomeBlock[] {
  const blocks: HomeBlock[] = [];
  if (
    headquartersId !== null &&
    hasPermission(user, 'finance:approve', headquartersId)
  ) {
    blocks.push('approvals');
  }
  if (hasPermissionAnywhere(user, 'finance:read')) blocks.push('finance');
  if (hasPermissionAnywhere(user, 'finance:write')) blocks.push('my-requests');
  if (hasPermissionAnywhere(user, 'members:read')) blocks.push('members');
  if (
    hasPermission(user, 'access:manage-users') ||
    hasPermission(user, 'organization:manage')
  ) {
    blocks.push('admin');
  }
  return blocks;
}
