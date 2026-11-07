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
  /** Cardápio, insumos e movimentos de estoque, abrir o caixa e o limite do fiado desta congregação. */
  canManage(congregationId: CongregationId): boolean;
  /** Vender, cancelar venda, receber fiado e cancelar recebimento nesta congregação (`canteen:sell`). */
  canSell(congregationId: CongregationId): boolean;
  /** O histórico dos caixas (totais, movimentos, fechamento), sem nomes nem quem deve (`canteen:cash-read`). */
  canReadCash(congregationId: CongregationId): boolean;
}

export interface MemberInfo {
  id: string;
  fullName: string;
  congregationId: CongregationId;
}

/**
 * Porta para a consulta mínima do `members` (ADR 0001, ADR 0015): a Cantina guarda só o id do membro do fiado. Membro
 * anonimizado nunca aparece. Revela nomes: quem chama registra a leitura na trilha ANTES de devolver (ADR 0013).
 */
export interface MemberDirectory {
  findMany(
    organizationId: OrganizationId,
    ids: readonly string[],
  ): Promise<MemberInfo[]>;
  /** `term` em texto comum; a normalização é do `members`. Ordenado por nome. */
  search(
    organizationId: OrganizationId,
    criteria: {
      congregationIds: readonly CongregationId[] | null;
      term: string | null;
      limit: number;
    },
  ): Promise<MemberInfo[]>;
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
