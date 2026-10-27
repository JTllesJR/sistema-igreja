import type { CurrentUser } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import { homeBlocksFor } from './home';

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

const treasurer = [
  'finance:read',
  'finance:write',
  'finance:read-individual',
  'organization:read',
];
const leader = [
  'members:read',
  'members:write',
  'organization:read',
  'finance:read',
  'finance:approve',
];
const board = ['finance:read', 'finance:approve', 'members:read'];

describe('homeBlocksFor', () => {
  it('Tesoureiro: resumo e os próprios pedidos, sem fila nem membros', () => {
    expect(
      homeBlocksFor(user(role('Tesoureiro', treasurer, 'norte')), 'hq'),
    ).toEqual(['finance', 'my-requests']);
  });

  it('Secretário: só membros', () => {
    expect(
      homeBlocksFor(
        user(role('Secretário', ['members:read', 'members:write'], 'norte')),
        'hq',
      ),
    ).toEqual(['members']);
  });

  it('Dirigente fora da sede não tem a fila; na sede, tem', () => {
    expect(
      homeBlocksFor(user(role('Dirigente', leader, 'norte')), 'hq'),
    ).toEqual(['finance', 'members']);
    expect(homeBlocksFor(user(role('Dirigente', leader, 'hq')), 'hq')).toEqual([
      'approvals',
      'finance',
      'members',
    ]);
  });

  it('Diretoria (igreja toda): fila primeiro, resumo e membros', () => {
    expect(homeBlocksFor(user(role('Diretoria', board)), 'hq')).toEqual([
      'approvals',
      'finance',
      'members',
    ]);
  });

  it('sem saber qual é a sede, não oferece a fila', () => {
    expect(homeBlocksFor(user(role('Diretoria', board)), null)).toEqual([
      'finance',
      'members',
    ]);
  });

  it('Administrador (curinga): tudo, com a administração por último', () => {
    expect(homeBlocksFor(user(role('Administrador', ['*'])), 'hq')).toEqual([
      'approvals',
      'finance',
      'my-requests',
      'members',
      'admin',
    ]);
  });

  it('vários papéis somam os blocos, sem repetir', () => {
    expect(
      homeBlocksFor(
        user(
          role('Tesoureiro', treasurer, 'norte'),
          role('Secretário', ['members:read', 'members:write'], 'norte'),
        ),
        'hq',
      ),
    ).toEqual(['finance', 'my-requests', 'members']);
  });

  it('gerir acessos só na igreja toda abre a administração', () => {
    expect(
      homeBlocksFor(user(role('X', ['access:manage-users'], 'norte')), 'hq'),
    ).toEqual([]);
    expect(
      homeBlocksFor(user(role('Y', ['organization:manage'])), 'hq'),
    ).toEqual(['admin']);
  });

  it('sem papel nenhum, nenhum bloco', () => {
    expect(homeBlocksFor(user(), 'hq')).toEqual([]);
  });
});
