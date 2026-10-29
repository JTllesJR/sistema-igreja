import { DomainError } from '../../../shared/domain/domain-error.js';

/** Classe inexistente, de outra igreja ou de congregação que o usuário não vê: a mesma resposta (ADR 0003). */
export class ClassNotFoundError extends DomainError {
  constructor() {
    super('sunday_school.class_not_found', 'Classe não encontrada.');
  }
}

export class StudentNotFoundError extends DomainError {
  constructor() {
    super('sunday_school.student_not_found', 'Aluno não encontrado.');
  }
}

export class TermNotFoundError extends DomainError {
  constructor() {
    super('sunday_school.term_not_found', 'Mandato não encontrado.');
  }
}

/** O usuário vê a EBD da congregação, mas não pode mexer nela. */
export class SundaySchoolAccessDeniedError extends DomainError {
  constructor() {
    super(
      'sunday_school.access_denied',
      'Você não tem permissão para mexer na EBD desta congregação.',
    );
  }
}

/** A congregação não existe nesta igreja ou está inativa. */
export class CongregationUnavailableError extends DomainError {
  constructor() {
    super(
      'sunday_school.congregation_unavailable',
      'Escolha uma congregação ativa desta igreja.',
    );
  }
}

export class ClassNameInUseError extends DomainError {
  constructor() {
    super(
      'sunday_school.class_name_in_use',
      'Já existe uma classe com este nome nesta congregação.',
    );
  }
}

/** O membro já é aluno da EBD desta congregação (mudar de classe é pela matrícula, não por um aluno novo). */
export class StudentAlreadyExistsError extends DomainError {
  constructor() {
    super(
      'sunday_school.student_already_exists',
      'Este membro já é aluno da EBD desta congregação.',
    );
  }
}

/** O membro não existe nesta igreja, foi anonimizado ou congrega em outra congregação. */
export class MemberUnavailableError extends DomainError {
  constructor() {
    super(
      'sunday_school.member_unavailable',
      'Escolha um membro desta congregação.',
    );
  }
}

/** Dois mandatos do mesmo cargo (ou do mesmo professor na mesma classe) ao mesmo tempo. */
export class TermOverlapError extends DomainError {
  constructor() {
    super(
      'sunday_school.term_overlap',
      'Já há alguém neste cargo nesse período. Encerre o mandato anterior antes.',
    );
  }
}

/** O domingo está fechado: para mudar, reabra (com a permissão e um motivo, ADR 0025, item 4). */
export class LessonClosedError extends DomainError {
  constructor() {
    super(
      'sunday_school.lesson_closed',
      'Este domingo já foi fechado. Para mudar, reabra com um motivo.',
    );
  }
}

/** Não há lançamento da EBD nesta data (nada para fechar, reabrir ou relatar). */
export class LessonNotFoundError extends DomainError {
  constructor() {
    super(
      'sunday_school.lesson_not_found',
      'Não há lançamentos da EBD nesta data.',
    );
  }
}

export class CashEntryNotFoundError extends DomainError {
  constructor() {
    super('sunday_school.cash_entry_not_found', 'Lançamento não encontrado.');
  }
}

/** A despesa deixaria o caixa da EBD negativo. */
export class InsufficientCashError extends DomainError {
  constructor() {
    super(
      'sunday_school.insufficient_cash',
      'O caixa da EBD não tem saldo para esta saída.',
    );
  }
}

/** Já estornado, ou é ele mesmo um estorno: não se estorna duas vezes. */
export class NotReversibleError extends DomainError {
  constructor() {
    super(
      'sunday_school.not_reversible',
      'Este lançamento já foi estornado (ou é um estorno).',
    );
  }
}

export class MagazineMovementNotFoundError extends DomainError {
  constructor() {
    super(
      'sunday_school.magazine_movement_not_found',
      'Movimento de revistas não encontrado.',
    );
  }
}

/** Entregar (ou desfazer uma chegada) deixaria o estoque do trimestre negativo. */
export class InsufficientMagazinesError extends DomainError {
  constructor() {
    super(
      'sunday_school.insufficient_magazines',
      'Não há revistas suficientes deste título no trimestre.',
    );
  }
}
