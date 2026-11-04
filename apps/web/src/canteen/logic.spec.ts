import type { CurrentUser } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import {
  formatAmount,
  formatQuantity,
  isCanteenOnly,
  parseQuantity,
} from './logic';

const user = (...permissions: string[][]): CurrentUser =>
  ({
    roles: permissions.map((p) => ({ permissions: p, congregationId: 'c1' })),
  }) as unknown as CurrentUser;

describe('só a Cantina', () => {
  it('é quem tem apenas permissões da Cantina', () => {
    expect(isCanteenOnly(user(['canteen:read', 'canteen:manage']))).toBe(true);
    expect(isCanteenOnly(user(['canteen:read'], ['calendar:read']))).toBe(
      false,
    );
    expect(isCanteenOnly(user(['*']))).toBe(false);
    expect(isCanteenOnly(user())).toBe(false);
  });
});

describe('quantidades em milésimos', () => {
  it('lê o que a pessoa digita, com vírgula, sem ponto flutuante', () => {
    expect(parseQuantity('1,5')).toBe(1500);
    expect(parseQuantity('0,25')).toBe(250);
    expect(parseQuantity(' 12 ')).toBe(12_000);
    expect(parseQuantity('0,001')).toBe(1);
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity('1.5')).toBeNull();
    expect(parseQuantity('1,2345')).toBeNull();
    expect(parseQuantity('')).toBeNull();
  });

  it('escreve sem zeros sobrando, com a unidade e o plural', () => {
    expect(formatQuantity(1500)).toBe('1,5');
    expect(formatQuantity(2000)).toBe('2');
    expect(formatQuantity(-250)).toBe('-0,25');
    expect(formatAmount(1500, 'kg')).toBe('1,5 kg');
    expect(formatAmount(3000, 'un')).toBe('3 unidades');
    expect(formatAmount(1000, 'pct')).toBe('1 pacote');
  });
});
