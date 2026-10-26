import type { CurrentUser, Entry } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import {
  canCancel,
  canReverse,
  emptyEntryForm,
  toExpenseRequest,
  toIncomeRequest,
  today,
  validateEntry,
} from './logic';

const user = (
  permissions: string[],
  congregationId: string | null = 'c1',
  id = 'u1',
): CurrentUser => ({
  id,
  organizationId: 'o',
  email: 'a@b.com',
  mustChangePassword: false,
  roles: [
    {
      roleId: 'r',
      roleName: 'Tesoureiro',
      isSystem: true,
      permissions,
      congregationId,
    },
  ],
});
const treasurer = user(['finance:read', 'finance:write']);

const entry = (over: Partial<Entry> = {}): Entry => ({
  id: 'e1',
  congregationId: 'c1',
  accountId: 'a1',
  kind: 'ORDINARY',
  direction: 'IN',
  amountCents: 1000,
  occurredOn: '2026-10-20',
  description: null,
  categoryId: 'cat',
  memberLinked: false,
  member: null,
  transferId: null,
  reversesEntryId: null,
  reversedBy: null,
  status: 'CONFIRMED',
  requestedBy: 'u9',
  requestedAt: '2026-10-20T12:00:00.000Z',
  decidedBy: null,
  decidedAt: null,
  decisionNote: null,
  ...over,
});

describe('canReverse', () => {
  it('confirmado, comum ou saldo inicial, sem estorno, por quem lança na congregação', () => {
    expect(canReverse(treasurer, entry())).toBe(true);
    expect(canReverse(treasurer, entry({ kind: 'OPENING_BALANCE' }))).toBe(
      true,
    );
  });

  it.each([
    ['pendente', { status: 'PENDING' }],
    ['recusado', { status: 'REJECTED' }],
    ['já estornado', { reversedBy: 'e2' }],
    ['é um estorno', { kind: 'REVERSAL' }],
    ['é um repasse', { kind: 'TRANSFER' }],
    ['de outra congregação', { congregationId: 'c2' }],
  ] as const)('não oferece quando %s', (_, over) => {
    expect(canReverse(treasurer, entry(over as Partial<Entry>))).toBe(false);
  });

  it('quem só lê não estorna', () => {
    expect(canReverse(user(['finance:read']), entry())).toBe(false);
  });
});

describe('canCancel', () => {
  it('pendente: quem pediu cancela, mesmo sem lançar na congregação', () => {
    const requester = user(['finance:read'], 'c2', 'u9');
    expect(canCancel(requester, entry({ status: 'PENDING' }))).toBe(true);
  });

  it('pendente: quem lança na congregação também cancela; decidido, ninguém', () => {
    expect(canCancel(treasurer, entry({ status: 'PENDING' }))).toBe(true);
    expect(canCancel(treasurer, entry({ status: 'CONFIRMED' }))).toBe(false);
    expect(
      canCancel(user(['finance:read']), entry({ status: 'PENDING' })),
    ).toBe(false);
  });
});

describe('today', () => {
  it('usa o dia LOCAL, não o UTC (23h no Brasil ainda é hoje)', () => {
    expect(today(new Date(2026, 9, 25, 23, 30))).toBe('2026-10-25');
    expect(today(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  });
});

describe('validateEntry e conversões', () => {
  const filled = {
    ...emptyEntryForm('2026-10-20'),
    accountId: 'a1',
    categoryId: 'cat',
    amount: '1.234,56',
    description: '  dízimo  ',
  };

  it('formulário completo: sem erros, valor em centavos e texto aparado', () => {
    expect(validateEntry(filled, { needsCategory: true })).toEqual({});
    expect(toIncomeRequest(filled)).toEqual({
      accountId: 'a1',
      categoryId: 'cat',
      amountCents: 123456,
      occurredOn: '2026-10-20',
      description: 'dízimo',
      memberId: null,
    });
  });

  it('a saída nunca leva membro', () => {
    expect(toExpenseRequest({ ...filled, memberId: 'm1' })).not.toHaveProperty(
      'memberId',
    );
  });

  it('aponta cada campo com a chave que a API usa', () => {
    const errors = validateEntry(
      { ...emptyEntryForm(''), amount: '12.34' },
      { needsCategory: true },
    );
    expect(Object.keys(errors).sort()).toEqual([
      'accountId',
      'amountCents',
      'categoryId',
      'occurredOn',
    ]);
    expect(errors['amountCents']).toContain('1.234,56');
  });

  it('saldo inicial não pede categoria; data no futuro é recusada', () => {
    const errors = validateEntry(
      { ...filled, categoryId: '', occurredOn: '2999-01-01' },
      { needsCategory: false },
    );
    expect(errors).toEqual({ occurredOn: 'A data não pode ser no futuro.' });
  });
});
