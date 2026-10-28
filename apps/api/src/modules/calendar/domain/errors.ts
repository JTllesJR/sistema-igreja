import { DomainError } from '../../../shared/domain/domain-error.js';

/** Evento inexistente, de outra igreja ou de uma congregação que o usuário não vê: a resposta é a mesma (ADR 0003). */
export class EventNotFoundError extends DomainError {
  constructor() {
    super('calendar.event_not_found', 'Evento não encontrado.');
  }
}

/** O usuário vê o evento (ou a congregação), mas não pode cadastrar nem alterar nela. */
export class CalendarAccessDeniedError extends DomainError {
  constructor() {
    super(
      'calendar.access_denied',
      'Você não tem permissão para mexer na agenda desta congregação.',
    );
  }
}

/** A congregação não existe nesta igreja ou está inativa. */
export class CongregationUnavailableError extends DomainError {
  constructor() {
    super(
      'calendar.congregation_unavailable',
      'Escolha uma congregação ativa desta igreja.',
    );
  }
}

/** A data pedida não é uma ocorrência deste evento (ou o evento não se repete). */
export class NotAnOccurrenceError extends DomainError {
  constructor() {
    super(
      'calendar.not_an_occurrence',
      'Esta data não é uma ocorrência do evento.',
    );
  }
}
