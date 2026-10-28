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

/** "Bom dia" até meio-dia, "Boa tarde" até as 18h, "Boa noite" depois (e de madrugada). */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Para a saudação: o primeiro nome ("Joel Telles" -> "Joel"); sem nome, nada (a saudação fica sem vocativo). */
export const firstName = (name: string | null): string | null =>
  name?.trim().split(/\s+/)[0] ?? null;

export interface QuickAction {
  to: string;
  label: string;
  icon:
    | 'plus'
    | 'check'
    | 'users'
    | 'key'
    | 'shield'
    | 'building'
    | 'clock'
    | 'calendar';
}

/**
 * Os atalhos da tela inicial: as ações mais comuns que as permissões alcançam (o menu continua com tudo). A regra de cada um
 * é a mesma da tela de destino.
 */
export function quickActionsFor(
  user: CurrentUser,
  headquartersId: string | null,
): QuickAction[] {
  const actions: QuickAction[] = [];
  if (hasPermissionAnywhere(user, 'finance:write')) {
    actions.push(
      {
        to: '/financeiro/lancamentos/entrada',
        label: 'Nova entrada',
        icon: 'plus',
      },
      {
        to: '/financeiro/lancamentos/saida',
        label: 'Pedir saída',
        icon: 'plus',
      },
    );
  }
  if (
    headquartersId !== null &&
    hasPermission(user, 'finance:approve', headquartersId)
  ) {
    actions.push({
      to: '/financeiro/aprovacoes',
      label: 'Abrir a fila',
      icon: 'check',
    });
  }
  if (hasPermissionAnywhere(user, 'members:write')) {
    actions.push({ to: '/membros/novo', label: 'Novo membro', icon: 'users' });
  }
  if (hasPermissionAnywhere(user, 'calendar:write')) {
    actions.push({
      to: '/agenda/novo',
      label: 'Novo evento',
      icon: 'calendar',
    });
  }
  if (hasPermission(user, 'access:manage-users')) {
    actions.push(
      { to: '/usuarios/novo', label: 'Novo usuário', icon: 'key' },
      { to: '/papeis', label: 'Papéis', icon: 'shield' },
    );
  }
  if (hasPermission(user, 'organization:manage')) {
    actions.push({
      to: '/congregacoes/nova',
      label: 'Nova congregação',
      icon: 'building',
    });
  }
  if (hasPermission(user, 'audit:read')) {
    actions.push({
      to: '/auditoria',
      label: 'Trilha de auditoria',
      icon: 'clock',
    });
  }
  return actions;
}
