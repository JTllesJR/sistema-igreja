import { describe, expect, it } from 'vitest';
import {
  describePermission,
  groupPermissions,
  togglePermission,
  toRoleRequest,
  validateRoleForm,
} from './logic';

const catalog = [
  { key: 'finance:read', description: 'Ver os números.' },
  { key: 'members:read', description: 'Ver os membros.' },
  { key: 'finance:write', description: 'Lançar.' },
  { key: 'novo:modulo', description: 'Algo novo.' },
];

describe('groupPermissions', () => {
  it('agrupa por módulo na ordem do catálogo, com o nome em português', () => {
    expect(
      groupPermissions(catalog).map((g) => [
        g.label,
        g.items.map((i) => i.key),
      ]),
    ).toEqual([
      ['Financeiro', ['finance:read', 'finance:write']],
      ['Membros', ['members:read']],
      ['novo', ['novo:modulo']],
    ]);
  });
});

describe('describePermission', () => {
  it('usa a descrição do catálogo; o curinga e o desconhecido têm texto próprio', () => {
    expect(describePermission('members:read', catalog)).toBe('Ver os membros.');
    expect(describePermission('*', catalog)).toBe(
      'Tudo (o curinga do Administrador)',
    );
    expect(describePermission('access:manage-users', catalog)).toBe(
      'access:manage-users',
    );
  });
});

describe('togglePermission', () => {
  it('marca em ordem e desmarca', () => {
    const marked = togglePermission(['members:read'], 'finance:read');
    expect(marked).toEqual(['finance:read', 'members:read']);
    expect(togglePermission(marked, 'members:read')).toEqual(['finance:read']);
  });
});

describe('validateRoleForm', () => {
  it('exige nome de 2 a 60 caracteres e ao menos uma permissão', () => {
    expect(validateRoleForm({ name: ' a ', permissions: [] })).toEqual({
      name: 'Use de 2 a 60 caracteres.',
      permissions: 'Marque pelo menos uma permissão.',
    });
    expect(
      validateRoleForm({ name: 'x'.repeat(61), permissions: ['finance:read'] }),
    ).toEqual({ name: 'Use de 2 a 60 caracteres.' });
    expect(
      validateRoleForm({ name: 'Conferente', permissions: ['finance:read'] }),
    ).toEqual({});
  });

  it('o limite é inclusivo: 2 e 60 caracteres passam', () => {
    expect(validateRoleForm({ name: 'ab', permissions: ['x'] })).toEqual({});
    expect(
      validateRoleForm({ name: 'x'.repeat(60), permissions: ['x'] }),
    ).toEqual({});
  });
});

describe('toRoleRequest', () => {
  it('apara o nome', () => {
    expect(
      toRoleRequest({ name: '  Conferente ', permissions: ['finance:read'] }),
    ).toEqual({ name: 'Conferente', permissions: ['finance:read'] });
  });
});
