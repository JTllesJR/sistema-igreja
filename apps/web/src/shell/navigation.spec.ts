import type { CurrentUser } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import { activeItem, describeRoles, navigationFor } from './navigation';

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
const labels = (u: CurrentUser) => navigationFor(u).map((i) => i.label);

describe('navigationFor', () => {
  it('o Administrador (curinga) vê tudo o que existe', () => {
    expect(
      navigationFor(user(role('Administrador', ['*'])), 'hq').map(
        (i) => i.label,
      ),
    ).toEqual([
      'Início',
      'Resumo financeiro',
      'Aprovações',
      'Lançamentos',
      'Contas e categorias',
      'Contribuições',
      'Membros',
      'Agenda',
      'EBD',
      'Cantina',
      'Congregações',
      'Usuários',
      'Papéis',
      'Trilha de auditoria',
    ]);
  });

  it('a Agenda aparece para quem a lê em alguma congregação', () => {
    expect(labels(user(role('Tesoureiro', ['calendar:read'], 'c1')))).toContain(
      'Agenda',
    );
    expect(
      labels(user(role('Tesoureiro', ['finance:read'], 'c1'))),
    ).not.toContain('Agenda');
  });

  it('o Secretário da EBD vê a EBD e não vê o financeiro nem os membros', () => {
    const ebd = labels(
      user(
        role(
          'Secretário da EBD',
          ['sunday-school:read', 'sunday-school:write', 'organization:read'],
          'c1',
        ),
      ),
    );
    expect(ebd).toEqual(['Início', 'EBD', 'Congregações']);
  });

  it('quem só vê o caixa da EBD (o Tesoureiro) tem o Caixa da EBD, não a EBD', () => {
    const items = labels(
      user(
        role('Tesoureiro', ['finance:read', 'sunday-school:cash-read'], 'c1'),
      ),
    );
    expect(items).toContain('Caixa da EBD');
    expect(items).not.toContain('EBD');
  });

  it('quem só vê o caixa da Cantina (o Tesoureiro) tem o Caixa da Cantina, não a Cantina', () => {
    const items = navigationFor(
      user(role('Tesoureiro', ['finance:read', 'canteen:cash-read'], 'c1')),
    );
    expect(items.map((i) => i.label)).toContain('Caixa da Cantina');
    expect(items.map((i) => i.label)).not.toContain('Cantina');
    expect(items.find((i) => i.label === 'Caixa da Cantina')?.to).toBe(
      '/cantina/caixas',
    );
    // Quem lê a Cantina tem a Cantina inteira, sem o item à parte.
    expect(
      labels(
        user(role('Cantina', ['canteen:read', 'canteen:cash-read'], 'c1')),
      ),
    ).not.toContain('Caixa da Cantina');
  });

  it('quem tem só a Cantina vê só as partes da Cantina, nem o Início (ADR 0027 e 0032)', () => {
    expect(
      labels(user(role('Cantina', ['canteen:read', 'canteen:manage'], 'c1'))),
    ).toEqual([
      'Cantina',
      'Vender',
      'Pedidos',
      'Caixa',
      'Fiado',
      'Clientes',
      'Cardápio',
      'Estoque',
      'Fechamentos',
      'Relatórios',
    ]);
    // Com outro papel junto, o menu volta ao normal e a Cantina entra nele.
    expect(
      labels(
        user(
          role('Cantina', ['canteen:read', 'canteen:manage'], 'c1'),
          role('Secretário', ['members:read'], 'c1'),
        ),
      ),
    ).toEqual(['Início', 'Membros', 'Cantina']);
  });

  it('a trilha só aparece para quem a lê na igreja toda (a API exige assim)', () => {
    expect(labels(user(role('Diretoria', ['audit:read'])))).toContain(
      'Trilha de auditoria',
    );
    expect(labels(user(role('X', ['audit:read'], 'c1')))).not.toContain(
      'Trilha de auditoria',
    );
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
      'Resumo financeiro',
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

describe('Aprovações: só para quem aprova NA SEDE', () => {
  const approver = (congregationId: string | null) =>
    user(
      role('Dirigente', ['finance:read', 'finance:approve'], congregationId),
    );
  const sees = (u: CurrentUser, hq: string | null) =>
    navigationFor(u, hq).some((i) => i.label === 'Aprovações');

  it('aprova na sede (ou na igreja toda): vê', () => {
    expect(sees(approver('hq'), 'hq')).toBe(true);
    expect(sees(approver(null), 'hq')).toBe(true);
  });

  it('aprova em OUTRA congregação, ou a sede ainda não é conhecida: não vê', () => {
    expect(sees(approver('c2'), 'hq')).toBe(false);
    expect(sees(approver(null), null)).toBe(false);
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

describe('activeItem', () => {
  const items = navigationFor(
    {
      id: 'u',
      organizationId: 'o',
      name: null,
      mustChangePassword: false,
      tutorialPending: false,
      memberId: null,
      photoId: null,
      email: 'a@b.com',
      roles: [
        {
          roleId: 'a',
          roleName: 'Administrador',
          isSystem: true,
          permissions: ['*'],
          congregationId: null,
        },
      ],
    },
    'hq',
  );

  it.each([
    ['/', '/'],
    ['/financeiro', '/financeiro'],
    ['/financeiro/lancamentos', '/financeiro/lancamentos'],
    ['/financeiro/lancamentos/entrada', '/financeiro/lancamentos'],
    ['/financeiro/contribuicoes/123', '/financeiro/contribuicoes'],
    ['/membros/123/editar', '/membros'],
    ['/papeis/novo', '/papeis'],
  ])('em %s acende só %s', (pathname, expected) => {
    expect(activeItem(items, pathname)).toBe(expected);
  });

  it('página fora do menu não acende nada (nem o Início)', () => {
    expect(activeItem(items, '/conta')).toBeNull();
    expect(activeItem(items, '/financeirox')).toBeNull();
  });
});
