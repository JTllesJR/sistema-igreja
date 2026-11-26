import type { CurrentUser } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import { bottomBarFor, keyboardOpen, opensKeyboard } from './navigation';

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
const shortcuts = (u: CurrentUser) =>
  bottomBarFor(u, 'hq').shortcuts.map((i) => i.label);

describe('bottomBarFor (ADR 0032, item 3)', () => {
  it('quem é só da Cantina vende no botão do centro e tem os atalhos da Cantina', () => {
    const canteen = user(
      role('Cantina', ['canteen:read', 'canteen:sell', 'canteen:manage'], 'c1'),
    );
    expect(bottomBarFor(canteen, 'hq').center).toEqual({
      kind: 'link',
      label: 'Vender',
      icon: 'dollar',
      to: '/cantina/vender',
    });
    expect(shortcuts(canteen)).toEqual(['Cantina', 'Fiado', 'Cardápio']);
  });

  it('só da Cantina, mas sem vender: atalhos sem o botão do centro', () => {
    const viewer = user(role('Cantina', ['canteen:read'], 'c1'));
    expect(bottomBarFor(viewer, 'hq').center).toBeNull();
    expect(shortcuts(viewer)).toEqual(['Cantina', 'Fiado', 'Cardápio']);
  });

  it('o Administrador lança no centro (Entrada e Saída) e tem 3 atalhos', () => {
    const admin = user(role('Administrador', ['*']));
    const bar = bottomBarFor(admin, 'hq');
    expect(bar.center?.label).toBe('Lançar');
    expect(
      bar.center?.kind === 'sheet' && bar.center.options.map((o) => o.to),
    ).toEqual([
      '/financeiro/lancamentos/entrada',
      '/financeiro/lancamentos/saida',
    ]);
    expect(shortcuts(admin)).toEqual(['Início', 'Membros', 'Agenda']);
  });

  it('o Tesoureiro lança no centro e tem os atalhos do financeiro', () => {
    const treasurer = user(
      role(
        'Tesoureiro',
        ['finance:read', 'finance:write', 'organization:read'],
        'c1',
      ),
    );
    expect(bottomBarFor(treasurer, 'hq').center?.label).toBe('Lançar');
    expect(shortcuts(treasurer)).toEqual([
      'Início',
      'Resumo financeiro',
      'Lançamentos',
    ]);
  });

  it('sem ação principal (Secretário da EBD): sem centro e até 4 atalhos', () => {
    const ebd = user(
      role(
        'Secretário da EBD',
        ['sunday-school:read', 'sunday-school:write', 'organization:read'],
        'c1',
      ),
    );
    expect(bottomBarFor(ebd, 'hq').center).toBeNull();
    expect(shortcuts(ebd)).toEqual(['Início', 'EBD', 'Congregações']);
  });

  it('sem centro, corta em 4 atalhos', () => {
    const reader = user(
      role(
        'Leitor',
        ['members:read', 'calendar:read', 'finance:read', 'sunday-school:read'],
        'c1',
      ),
    );
    expect(shortcuts(reader)).toEqual([
      'Início',
      'Membros',
      'Agenda',
      'Resumo financeiro',
    ]);
  });

  it('sem papel: só o Início', () => {
    expect(bottomBarFor(user(), null)).toEqual({
      shortcuts: [expect.objectContaining({ label: 'Início' })],
      center: null,
    });
  });

  it('com senha temporária ainda não trocada: nada (só o "Mais", com a conta)', () => {
    const pending = {
      ...user(role('Administrador', ['*'])),
      mustChangePassword: true,
    };
    expect(bottomBarFor(pending, 'hq')).toEqual({
      shortcuts: [],
      center: null,
    });
  });
});

describe('opensKeyboard (a barra some enquanto o teclado está aberto)', () => {
  it('texto, e-mail, número, data, área de texto e editável abrem o teclado', () => {
    for (const type of [
      'text',
      'email',
      'tel',
      'number',
      'search',
      'password',
      'date',
    ])
      expect(opensKeyboard({ tagName: 'INPUT', type })).toBe(true);
    expect(opensKeyboard({ tagName: 'TEXTAREA' })).toBe(true);
    expect(opensKeyboard({ tagName: 'DIV', isContentEditable: true })).toBe(
      true,
    );
  });

  it('caixa de marcar, opção, arquivo, botão, lista e nada em foco não abrem', () => {
    for (const type of ['checkbox', 'radio', 'file', 'submit', 'button'])
      expect(opensKeyboard({ tagName: 'INPUT', type })).toBe(false);
    expect(opensKeyboard({ tagName: 'SELECT', type: 'select-one' })).toBe(
      false,
    );
    expect(opensKeyboard({ tagName: 'BUTTON', type: 'submit' })).toBe(false);
    expect(opensKeyboard(null)).toBe(false);
  });
});

describe('keyboardOpen', () => {
  const input = { tagName: 'INPUT', type: 'text' };
  it('campo de digitar em foco e a tela visível encolheu: aberto', () => {
    expect(keyboardOpen(input, 420, 812)).toBe(true);
  });
  it('campo em foco sem a tela encolher (computador, teclado físico): fechado', () => {
    expect(keyboardOpen(input, 812, 812)).toBe(false);
    expect(keyboardOpen(input, 700, 812)).toBe(false);
  });
  it('tela encolheu sem campo de digitar em foco: fechado', () => {
    expect(keyboardOpen({ tagName: 'BUTTON' }, 420, 812)).toBe(false);
  });
});
