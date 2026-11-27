import { describe, expect, it } from 'vitest';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import { Customer } from './customers.js';
import { congId, customerId, orgId } from './testing/fixtures.js';

const make = (name: string, phone: string | null) =>
  Customer.create({
    id: customerId(1),
    organizationId: orgId(),
    congregationId: congId(1),
    name,
    phone,
  });

describe('cliente da Cantina (ADR 0033)', () => {
  it('nome de 2 a 60 caracteres, sem espaços sobrando', () => {
    expect(thrownBy(() => make('A', null))).toMatchObject({ field: 'name' });
    expect(make('  Lia   Visitante ', null).name).toBe('Lia Visitante');
  });

  it('telefone: só os dígitos, com DDD (10 ou 11); vazio é nenhum', () => {
    expect(make('Lia', '(27) 99999-1234').phone).toBe('27999991234');
    expect(make('Lia', '27 3333 4444').phone).toBe('2733334444');
    expect(make('Lia', '   ').phone).toBeNull();
    expect(make('Lia', null).phone).toBeNull();
    expect(thrownBy(() => make('Lia', '99999-1234'))).toMatchObject({
      field: 'phone',
    });
    expect(thrownBy(() => make('Lia', '279999912345'))).toMatchObject({
      field: 'phone',
    });
  });

  it('editar troca o nome e o telefone', () => {
    const lia = make('Lia', null);
    lia.update({ name: 'Lia Souza', phone: '27999991234' });
    expect(lia).toMatchObject({ name: 'Lia Souza', phone: '27999991234' });
  });
});
