import { describe, expect, it } from 'vitest';
import { TINTS, tintClass, tintFor } from './tint';

describe('tintFor', () => {
  it('o mesmo nome dá sempre o mesmo par de cores', () => {
    expect(tintFor('Ana Souza')).toBe(tintFor('Ana Souza'));
  });

  it('ignora maiúsculas e espaços das pontas', () => {
    expect(tintFor(' ana souza ')).toBe(tintFor('Ana Souza'));
  });

  it('nomes diferentes se espalham pelos seis pares', () => {
    const names = Array.from({ length: 60 }, (_, i) => `Pessoa ${i}`);
    const used = new Set(names.map(tintFor));
    expect(used).toEqual(new Set(TINTS));
  });
});

describe('tintClass', () => {
  it('fundo claro e texto escuro da mesma família', () => {
    expect(tintClass('mint')).toBe('bg-mint-tint text-mint-ink');
  });
});
