import type { CurrentUser } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import { firstName, greeting, homeBlocksFor, quickActionsFor } from './home';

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
  name: null,
  mustChangePassword: false,
  tutorialPending: false,
  memberId: null,
  photoId: null,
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

describe('greeting', () => {
  it.each([
    [5, 'Bom dia'],
    [11, 'Bom dia'],
    [12, 'Boa tarde'],
    [17, 'Boa tarde'],
    [18, 'Boa noite'],
    [23, 'Boa noite'],
    [0, 'Boa noite'],
    [4, 'Boa noite'],
  ])('às %ih: %s', (hour, expected) => {
    expect(greeting(hour)).toBe(expected);
  });
});

describe('firstName', () => {
  it('o primeiro nome; sem nome, nulo', () => {
    expect(firstName('  Joel   Telles ')).toBe('Joel');
    expect(firstName('Maria')).toBe('Maria');
    expect(firstName(null)).toBeNull();
  });
});

describe('quickActionsFor', () => {
  const labels = (u: CurrentUser, hq: string | null = 'hq') =>
    quickActionsFor(u, hq).map((a) => a.label);

  it('Tesoureiro: lançar; Secretário: novo membro', () => {
    expect(labels(user(role('Tesoureiro', treasurer, 'norte')))).toEqual([
      'Nova entrada',
      'Pedir saída',
    ]);
    expect(
      labels(
        user(role('Secretário', ['members:read', 'members:write'], 'norte')),
      ),
    ).toEqual(['Novo membro']);
  });

  it('Diretoria: a fila e a trilha; sem sede conhecida, sem a fila', () => {
    const boardUser = user(role('Diretoria', [...board, 'audit:read']));
    expect(labels(boardUser)).toEqual(['Abrir a fila', 'Trilha de auditoria']);
    expect(labels(boardUser, null)).toEqual(['Trilha de auditoria']);
  });

  it('Administrador: tudo, na ordem', () => {
    expect(labels(user(role('Administrador', ['*'])))).toEqual([
      'Nova entrada',
      'Pedir saída',
      'Abrir a fila',
      'Novo membro',
      'Novo evento',
      'Novo usuário',
      'Papéis',
      'Nova congregação',
      'Trilha de auditoria',
    ]);
  });
});
