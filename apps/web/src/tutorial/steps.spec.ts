import type { CurrentUser } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_NAMES, tutorialFor } from './steps';

const userWith = (
  ...roles: { roleName: string; isSystem?: boolean; congregationId?: string }[]
): CurrentUser => ({
  id: 'u1',
  organizationId: 'o1',
  email: 'pessoa@igreja.com',
  name: null,
  mustChangePassword: false,
  tutorialPending: true,
  memberId: null,
  photoId: null,
  roles: roles.map((r, i) => ({
    roleId: `r${i}`,
    roleName: r.roleName,
    isSystem: r.isSystem ?? true,
    permissions: [],
    congregationId: r.congregationId ?? null,
  })),
});

const titles = (user: CurrentUser) => tutorialFor(user).map((s) => s.title);

describe('tutorialFor', () => {
  it('cada um dos sete papéis padrão tem passos próprios, depois do passo comum', () => {
    expect(DEFAULT_ROLE_NAMES).toHaveLength(7);
    const common = titles(userWith())[0];
    for (const roleName of DEFAULT_ROLE_NAMES) {
      const steps = titles(userWith({ roleName }));
      expect(steps[0]).toBe(common);
      expect(steps.length, roleName).toBeGreaterThan(1);
    }
  });

  it('a Cantina aprende a abrir o caixa, vender, o fiado e fechar o caixa, nessa ordem', () => {
    const text = tutorialFor(userWith({ roleName: 'Cantina' }))
      .map((s) => `${s.title} ${s.items.join(' ')}`)
      .join('\n');
    const order = ['Abrir o caixa', 'Vender', 'Fiado', 'Fechar o caixa'].map(
      (word) => text.indexOf(word),
    );
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('dois papéis: o passo comum uma vez, depois os passos de cada papel', () => {
    const treasurer = titles(userWith({ roleName: 'Tesoureiro' }));
    const secretary = titles(userWith({ roleName: 'Secretário' }));

    const both = titles(
      userWith({ roleName: 'Tesoureiro' }, { roleName: 'Secretário' }),
    );

    expect(both).toEqual([...treasurer, ...secretary.slice(1)]);
  });

  it('o mesmo papel em duas congregações conta uma vez', () => {
    expect(
      titles(
        userWith(
          { roleName: 'Tesoureiro', congregationId: 'c1' },
          { roleName: 'Tesoureiro', congregationId: 'c2' },
        ),
      ),
    ).toEqual(titles(userWith({ roleName: 'Tesoureiro' })));
  });

  it('papel personalizado (mesmo com nome de papel padrão) vê só o passo comum', () => {
    expect(
      titles(
        userWith(
          { roleName: 'Recepção', isSystem: false },
          { roleName: 'Cantina', isSystem: false },
        ),
      ),
    ).toEqual(titles(userWith()));
  });
});
