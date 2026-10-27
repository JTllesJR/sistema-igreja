import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { PersonName } from './person-name.js';

describe('PersonName', () => {
  it('apara e junta espaços repetidos', () => {
    expect(PersonName.create('  Maria   da  Silva ').value).toBe(
      'Maria da Silva',
    );
  });

  it('aceita de 2 a 120 caracteres, inclusive', () => {
    expect(PersonName.create('Jo').value).toBe('Jo');
    expect(PersonName.create('a'.repeat(120)).value).toHaveLength(120);
  });

  it.each(['', ' ', 'J', 'a'.repeat(121)])('recusa %j', (raw) => {
    expect(() => PersonName.create(raw)).toThrow(ValidationError);
  });
});
