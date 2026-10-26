import type { CurrentUser } from '@igreja/contracts';
import { hasPermission, hasPermissionAnywhere } from '../auth/permissions';

export type IconName = 'home' | 'users' | 'building' | 'key' | 'list' | 'bank';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  /** Uma linha para o atalho da tela inicial. */
  description: string;
}

/**
 * O menu de quem está logado: só o que o papel e o escopo permitem (ADR 0021, seção 7). É conforto, não proteção: a API
 * responde 403 a quem abrir a rota à mão. A regra de cada item é a mesma que a API exige para a tela abrir. Entra um item
 * aqui quando a tela dele existir, para o menu nunca levar a uma página vazia.
 */
export function navigationFor(user: CurrentUser): NavItem[] {
  const items: NavItem[] = [
    {
      to: '/',
      label: 'Início',
      icon: 'home',
      description: 'Resumo e atalhos.',
    },
  ];
  if (hasPermissionAnywhere(user, 'finance:read')) {
    items.push(
      {
        to: '/financeiro/lancamentos',
        label: 'Lançamentos',
        icon: 'list',
        description: 'Entradas, saídas e pedidos, com filtros.',
      },
      {
        to: '/financeiro/contas',
        label: 'Contas e categorias',
        icon: 'bank',
        description: 'Caixas e bancos, saldos e categorias.',
      },
    );
  }
  if (hasPermissionAnywhere(user, 'members:read')) {
    items.push({
      to: '/membros',
      label: 'Membros',
      icon: 'users',
      description: 'Buscar, cadastrar e consultar a ficha dos membros.',
    });
  }
  if (hasPermissionAnywhere(user, 'organization:read')) {
    items.push({
      to: '/congregacoes',
      label: 'Congregações',
      icon: 'building',
      description: 'A sede e as congregações da igreja.',
    });
  }
  if (hasPermission(user, 'access:manage-users')) {
    items.push({
      to: '/usuarios',
      label: 'Usuários',
      icon: 'key',
      description: 'Quem acessa o sistema e com qual papel.',
    });
  }
  return items;
}

/**
 * "Tesoureiro · Congregação Norte", um por papel. Sem o nome da congregação (a pessoa não lê congregações, ou a lista
 * ainda não chegou), mostra "uma congregação" em vez de um id.
 */
export function describeRoles(
  user: CurrentUser,
  congregationNames: ReadonlyMap<string, string>,
): string[] {
  return user.roles.map((role) => {
    const scope =
      role.congregationId === null
        ? 'igreja toda'
        : (congregationNames.get(role.congregationId) ?? 'uma congregação');
    return `${role.roleName} · ${scope}`;
  });
}
