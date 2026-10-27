import { describe, expect, it } from 'vitest';
import {
  actionLabel,
  dayEnd,
  dayStart,
  emptyAuditFilters,
  formatInstant,
  toAuditQuery,
  validateAuditFilters,
} from './logic';

describe('actionLabel', () => {
  it('traduz a ação conhecida e mostra a desconhecida como está', () => {
    expect(actionLabel('member.viewed')).toBe('Abriu a ficha de um membro');
    expect(actionLabel('finance.entry_approved')).toBe('Aprovou um pedido');
    expect(actionLabel('cantina.venda')).toBe('cantina.venda');
  });
});

describe('intervalo de dias', () => {
  it('o dia vai do primeiro ao último milissegundo, em UTC', () => {
    const start = dayStart('2026-10-26');
    const end = dayEnd('2026-10-26');
    expect(start).toMatch(/Z$/);
    expect(Date.parse(end) - Date.parse(start)).toBe(24 * 60 * 60 * 1000 - 1);
    expect(new Date(start).getDate()).toBe(26);
    expect(new Date(end).getDate()).toBe(26);
  });
});

describe('toAuditQuery', () => {
  it('sem filtro, pedido vazio', () => {
    expect(toAuditQuery(emptyAuditFilters())).toEqual({});
  });

  it('leva só o que foi informado, com os dias em instantes', () => {
    expect(
      toAuditQuery({
        module: 'member',
        from: '2026-10-01',
        to: '2026-10-26',
        actorId: 'u1',
      }),
    ).toEqual({
      module: 'member',
      actorId: 'u1',
      from: dayStart('2026-10-01'),
      to: dayEnd('2026-10-26'),
    });
  });
});

describe('validateAuditFilters', () => {
  it('fim antes do começo é erro; o mesmo dia não', () => {
    const base = emptyAuditFilters();
    expect(
      validateAuditFilters({ ...base, from: '2026-10-26', to: '2026-10-01' }),
    ).toEqual({ to: 'O fim não pode ser antes do começo.' });
    expect(
      validateAuditFilters({ ...base, from: '2026-10-26', to: '2026-10-26' }),
    ).toEqual({});
    expect(validateAuditFilters({ ...base, from: '2026-10-26' })).toEqual({});
  });
});

describe('formatInstant', () => {
  it('mostra no fuso pedido', () => {
    expect(formatInstant('2026-10-26T17:03:00Z', 'America/Sao_Paulo')).toBe(
      '26/10/2026, 14:03',
    );
  });
});
