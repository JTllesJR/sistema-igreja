import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type { CalendarEvent, EventCategory } from './calendar-event.js';
import type { EventId } from './ids.js';

export interface EventRangeCriteria {
  /** Em quais congregações procurar. `null` = a igreja toda; lista vazia = em nenhuma (o ESCOPO do usuário, ADR 0004). */
  congregationIds: readonly CongregationId[] | null;
  /** Dias "AAAA-MM-DD", inclusive. */
  from: string;
  to: string;
  category: EventCategory | null;
  /** Comparado sem caixa. */
  department: string | null;
}

/**
 * Repositório dos eventos da agenda (ADR 0024). Toda leitura recebe a igreja: um id de outra igreja é "não existe".
 *
 * - `save` usa travamento otimista: versão desatualizada é `ConcurrencyConflictError`; evento inexistente,
 *   `EventNotFoundError`. Grava as exceções junto, numa transação.
 * - `findInRange` devolve os eventos que PODEM ter ocorrência no período (únicos que o tocam; repetidos que começam até o
 *   fim dele e não terminaram antes do começo). Quem chama expande as ocorrências e filtra de vez.
 */
export interface CalendarEventRepository {
  add(event: CalendarEvent): Promise<void>;
  save(event: CalendarEvent): Promise<void>;
  remove(organizationId: OrganizationId, id: EventId): Promise<void>;
  findById(
    organizationId: OrganizationId,
    id: EventId,
  ): Promise<CalendarEvent | null>;
  findInRange(
    organizationId: OrganizationId,
    criteria: EventRangeCriteria,
  ): Promise<CalendarEvent[]>;
}
