import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { itemName } from './catalog.js';
import type { CustomerId } from './ids.js';

/** Telefone com DDD: só os dígitos, 10 (fixo) ou 11 (celular). Vazio = sem telefone. */
function phoneNumber(raw: string | null): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (digits === '') return null;
  if (digits.length < 10 || digits.length > 11) {
    throw new ValidationError('phone', 'Telefone inválido (com DDD).');
  }
  return digits;
}

/**
 * Cliente da Cantina (ADR 0033): quem compra e não é membro. Só o nome é obrigatório; o telefone ajuda a diferenciar
 * homônimos. Dado pessoal (ADR 0006): a leitura é auditada e a trilha nunca guarda o nome nem o telefone.
 */
export class Customer {
  #name: string;
  #phone: string | null;

  private constructor(
    readonly id: CustomerId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    name: string,
    phone: string | null,
    readonly version: number,
  ) {
    this.#name = name;
    this.#phone = phone;
  }

  static create(input: {
    id: CustomerId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    phone: string | null;
  }): Customer {
    return new Customer(
      input.id,
      input.organizationId,
      input.congregationId,
      itemName(input.name),
      phoneNumber(input.phone),
      0,
    );
  }

  static restore(input: {
    id: CustomerId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    phone: string | null;
    version: number;
  }): Customer {
    return new Customer(
      input.id,
      input.organizationId,
      input.congregationId,
      input.name,
      input.phone,
      input.version,
    );
  }

  get name(): string {
    return this.#name;
  }
  get phone(): string | null {
    return this.#phone;
  }

  update(input: { name: string; phone: string | null }): void {
    this.#name = itemName(input.name);
    this.#phone = phoneNumber(input.phone);
  }
}
