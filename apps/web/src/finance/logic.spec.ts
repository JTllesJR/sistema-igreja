import type { CurrentUser, Entry } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import {
  canCancel,
  canDecide,
  canReverse,
  groupApprovals,
  requestLabel,
  toTransferRequest,
  validateTransfer,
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
  name: null,
  mustChangePassword: false,
  tutorialPending: false,
  memberId: null,
  photoId: null,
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
      { ...emptyEntryForm(''), amount: '0,00' },
      { needsCategory: true },
    );
    expect(Object.keys(errors).sort()).toEqual([
      'accountId',
      'amountCents',
      'categoryId',
      'occurredOn',
    ]);
    expect(errors['amountCents']).toContain('maior que zero');
  });

  it('saldo inicial não pede categoria; data no futuro é recusada', () => {
    const errors = validateEntry(
      { ...filled, categoryId: '', occurredOn: '2999-01-01' },
      { needsCategory: false },
    );
    expect(errors).toEqual({ occurredOn: 'A data não pode ser no futuro.' });
  });
});

describe('fila da sede', () => {
  const pending = (over: Partial<Entry>) =>
    entry({ status: 'PENDING', ...over });

  it('junta as duas pernas de um repasse num item, saída primeiro, sem mudar a ordem da fila', () => {
    const items = groupApprovals([
      pending({ id: 'x1' }),
      pending({
        id: 't-in',
        transferId: 't1',
        direction: 'IN',
        kind: 'TRANSFER',
      }),
      pending({ id: 'x2' }),
      pending({
        id: 't-out',
        transferId: 't1',
        direction: 'OUT',
        kind: 'TRANSFER',
      }),
    ]);

    expect(
      items.map((i) => [i.id, i.isTransfer, i.entries.map((e) => e.id)]),
    ).toEqual([
      ['x1', false, ['x1']],
      ['t-in', true, ['t-out', 't-in']],
      ['x2', false, ['x2']],
    ]);
  });

  it('decide quem aprova NA SEDE e não pediu nenhuma das pernas', () => {
    const approver = user(['finance:approve'], 'hq', 'u1');
    const item = groupApprovals([pending({ requestedBy: 'u9' })])[0]!;
    const mine = groupApprovals([pending({ requestedBy: 'u1' })])[0]!;

    expect(canDecide(approver, item, 'hq')).toBe(true);
    expect(canDecide(approver, mine, 'hq')).toBe(false);
    expect(canDecide(approver, item, null)).toBe(false);
    // Mesmo quem aprova na igreja toda: sem sede conhecida (ou sem sede), a API recusaria.
    expect(canDecide(user(['finance:approve'], null), item, null)).toBe(false);
    expect(canDecide(user(['finance:approve'], 'c2'), item, 'hq')).toBe(false);
  });
});

describe('repasse', () => {
  const form = {
    ...emptyEntryForm('2026-10-20'),
    accountId: 'a1',
    toAccountId: 'a2',
    amount: '300,00',
  };

  it('converte para o pedido da API', () => {
    expect(validateTransfer(form)).toEqual({});
    expect(toTransferRequest(form)).toEqual({
      fromAccountId: 'a1',
      toAccountId: 'a2',
      amountCents: 30000,
      occurredOn: '2026-10-20',
      description: null,
    });
  });

  it('aponta origem e destino com as chaves da API', () => {
    const errors = validateTransfer({
      ...form,
      accountId: '',
      toAccountId: '',
    });
    expect(Object.keys(errors).sort()).toEqual([
      'fromAccountId',
      'toAccountId',
    ]);
  });
});

describe('requestLabel', () => {
  it('comum vira Entrada ou Saída; os outros, o próprio tipo', () => {
    expect(requestLabel(entry({ direction: 'OUT' }))).toBe('Saída');
    expect(requestLabel(entry({ direction: 'IN' }))).toBe('Entrada');
    expect(requestLabel(entry({ kind: 'REVERSAL', direction: 'OUT' }))).toBe(
      'Estorno',
    );
    expect(requestLabel(entry({ kind: 'OPENING_BALANCE' }))).toBe(
      'Saldo inicial',
    );
  });
});
