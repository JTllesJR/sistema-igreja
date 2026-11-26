import { describe, expect, it } from 'vitest';
import { type DuplicateKey, isProbableDuplicate } from './duplicate-member.js';

const key = (
  email: string | null = null,
  birthDate: string | null = null,
  nameKey = 'joao silva',
): DuplicateKey => ({ nameKey, email, birthDate });

describe('isProbableDuplicate', () => {
  it.each([
    ['mesmo e-mail', key('joao@x.com'), key('joao@x.com'), true],
    [
      'mesmo nascimento, sem e-mail na linha',
      key(null, '1980-02-01'),
      key(null, '1980-02-01'),
      true,
    ],
    [
      'e-mail diferente e nascimento só de um lado',
      key('joao@x.com'),
      key('outro@x.com', '2010-05-05'),
      false,
    ],
    [
      'nascimentos diferentes',
      key(null, '1980-02-01'),
      key(null, '1990-03-03'),
      false,
    ],
    ['os dois sem nada', key(), key(), true],
    [
      'nada comparável (um só nascimento, outro só e-mail)',
      key(null, '1980-02-01'),
      key('joao@x.com'),
      true,
    ],
    [
      'e-mail igual mesmo com nascimentos diferentes',
      key('joao@x.com', '1980-02-01'),
      key('joao@x.com', '1990-03-03'),
      true,
    ],
  ])('%s', (_caso, existing, row, expected) => {
    expect(isProbableDuplicate(existing, row)).toBe(expected);
    expect(isProbableDuplicate(row, existing)).toBe(expected);
  });

  it('nomes diferentes nunca são duplicados', () => {
    expect(
      isProbableDuplicate(
        key('joao@x.com', '1980-02-01'),
        key('joao@x.com', '1980-02-01', 'joao souza'),
      ),
    ).toBe(false);
  });
});
