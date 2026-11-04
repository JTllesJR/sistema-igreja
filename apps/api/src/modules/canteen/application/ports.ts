import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';

/**
 * O que o usuário pode fazer na Cantina, JÁ resolvido a partir das permissões dele (ADR 0004). A apresentação monta isto a
 * partir da política de acesso; os casos de uso decidem por escopo sem conhecer papéis.
 */
export interface CanteenAccess {
  /** Congregações cuja Cantina o usuário VÊ. `null` = a igreja toda. Lista vazia = nenhuma. */
  readableCongregations(): readonly CongregationId[] | null;
  canRead(congregationId: CongregationId): boolean;
  /** Cardápio, insumos e movimentos de estoque desta congregação. */
  canManage(congregationId: CongregationId): boolean;
}

/** Porta para o módulo `organization` (ADR 0001). */
export interface CongregationDirectory {
  /** `null` = não existe NESTA igreja. */
  statusOf(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<'ACTIVE' | 'INACTIVE' | null>;
  /** As congregações da igreja com o nome (para quem só tem a Cantina saber onde atua, sem `organization:read`). */
  list(organizationId: OrganizationId): Promise<
    {
      id: CongregationId;
      name: string;
      status: 'ACTIVE' | 'INACTIVE';
      isHeadquarters: boolean;
    }[]
  >;
}
