import type { CongregationId } from '../../../shared/domain/identifiers.js';

/**
 * O que o usuário pode fazer na agenda, JÁ resolvido a partir das permissões dele (ADR 0004). A apresentação monta isto a
 * partir da política de acesso; os casos de uso decidem por escopo sem conhecer papéis nem o `identity-access`.
 */
export interface CalendarAccess {
  /** Congregações cuja agenda o usuário pode VER. `null` = a igreja toda. Lista vazia = nenhuma. */
  readableCongregations(): readonly CongregationId[] | null;
  canRead(congregationId: CongregationId): boolean;
  /** Pode cadastrar, alterar e excluir eventos DESTA congregação? */
  canWrite(congregationId: CongregationId): boolean;
}
