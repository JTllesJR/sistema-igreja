import { ValidationError } from '../../../shared/domain/domain-error.js';
import { collapseWhitespace } from '../../../shared/domain/text.js';

/**
 * Nome de quem usa o sistema, para as telas mostrarem "Maria" em vez do e-mail. É dado pessoal (ADR 0006): aparece nas
 * telas de quem já vê o usuário, mas nunca vai para a trilha de auditoria (ADR 0013).
 */
export class PersonName {
  static readonly MIN_LENGTH = 2;
  static readonly MAX_LENGTH = 120;

  private constructor(readonly value: string) {}

  static create(raw: string): PersonName {
    const value = collapseWhitespace(raw);

    if (
      value.length < PersonName.MIN_LENGTH ||
      value.length > PersonName.MAX_LENGTH
    ) {
      throw new ValidationError(
        'name',
        `O nome deve ter entre ${PersonName.MIN_LENGTH} e ${PersonName.MAX_LENGTH} caracteres.`,
      );
    }
    return new PersonName(value);
  }
}
