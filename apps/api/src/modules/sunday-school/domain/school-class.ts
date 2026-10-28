import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { collapseWhitespace } from '../../../shared/domain/text.js';
import type { ClassId } from './ids.js';

const MIN_NAME = 2;
const MAX_NAME = 60;

function className(raw: string): string {
  const value = collapseWhitespace(raw);
  if (value.length < MIN_NAME || value.length > MAX_NAME) {
    throw new ValidationError(
      'name',
      `O nome da classe deve ter entre ${MIN_NAME} e ${MAX_NAME} caracteres.`,
    );
  }
  return value;
}

/**
 * Classe da EBD ("Adultos", "Jovens", "Primários"), de uma congregação. Não se apaga: tem alunos e domingos no histórico;
 * a que não funciona mais é **arquivada** (some das listas de lançamento, continua nos relatórios antigos).
 */
export class SchoolClass {
  #name: string;
  #active: boolean;

  private constructor(
    readonly id: ClassId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    name: string,
    active: boolean,
    readonly version: number,
  ) {
    this.#name = name;
    this.#active = active;
  }

  static create(input: {
    id: ClassId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
  }): SchoolClass {
    return new SchoolClass(
      input.id,
      input.organizationId,
      input.congregationId,
      className(input.name),
      true,
      0,
    );
  }

  static restore(input: {
    id: ClassId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    active: boolean;
    version: number;
  }): SchoolClass {
    return new SchoolClass(
      input.id,
      input.organizationId,
      input.congregationId,
      input.name,
      input.active,
      input.version,
    );
  }

  get name(): string {
    return this.#name;
  }

  get active(): boolean {
    return this.#active;
  }

  rename(name: string): void {
    this.#name = className(name);
  }

  setActive(active: boolean): void {
    this.#active = active;
  }
}
