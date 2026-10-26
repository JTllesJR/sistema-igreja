import type { CurrentUser } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import { describeRoles, navigationFor } from './navigation';

const role = (
  roleName: string,
  permissions: string[],
  congregationId: string | null = null,
): CurrentUser['roles'][number] => ({
  roleId: roleName,
  roleName,
  isSystem: true,
  permissions,
  congregationId,
});
const user = (...roles: CurrentUser['roles']): CurrentUser => ({
  id: 'u',
  organizationId: 'o',
  mustChangePassword: false,
  email: 'a@b.com',
  roles,
});
const labels = (u: CurrentUser) => navigationFor(u).map((i) => i.label);

describe('navigationFor', () => {
  it('o Administrador (curinga) vê tudo o que existe', () => {
    expect(labels(user(role('Administrador', ['*'])))).toEqual([
      'Início',
      'Lançamentos',
      'Contas e categorias',
      'Membros',
      'Congregações',
      'Usuários',
    ]);
  });

  it('o Secretário de UMA congregação vê membros e congregações, não usuários', () => {
    const secretary = user(
      role(
        'Secretário',
        ['members:read', 'members:write', 'organization:read'],
        'c1',
      ),
    );
    expect(labels(secretary)).toEqual(['Início', 'Membros', 'Congregações']);
  });

  it('o Tesoureiro vê o financeiro e não vê membros (não tem members:read)', () => {
    const treasurer = user(
      role(
        'Tesoureiro',
        ['finance:read', 'finance:write', 'organization:read'],
        'c1',
      ),
    );
    expect(labels(treasurer)).toEqual([
      'Início',
      'Lançamentos',
      'Contas e categorias',
      'Congregações',
    ]);
  });

  it('gerir acessos numa congregação só não abre "Usuários" (a API exige a igreja toda)', () => {
    expect(labels(user(role('X', ['access:manage-users'], 'c1')))).toEqual([
      'Início',
    ]);
  });

  it('sem papel: só o Início', () => {
    expect(labels(user())).toEqual(['Início']);
  });
});

describe('describeRoles', () => {
  it('papel e escopo, com o nome da congregação quando conhecido', () => {
    const u = user(
      role('Administrador', ['*']),
      role('Tesoureiro', ['finance:read'], 'c1'),
      role('Secretário', ['members:read'], 'c9'),
    );

    expect(describeRoles(u, new Map([['c1', 'Congregação Norte']]))).toEqual([
      'Administrador · igreja toda',
      'Tesoureiro · Congregação Norte',
      'Secretário · uma congregação',
    ]);
  });
});
