import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';

/**
 * O que o usuário pode fazer na EBD, JÁ resolvido a partir das permissões dele (ADR 0004). A apresentação monta isto a
 * partir da política de acesso; os casos de uso decidem por escopo sem conhecer papéis nem o `identity-access`.
 */
export interface SundaySchoolAccess {
  /** Congregações cuja EBD o usuário pode VER. `null` = a igreja toda. Lista vazia = nenhuma. */
  readableCongregations(): readonly CongregationId[] | null;
  canRead(congregationId: CongregationId): boolean;
  /** Pode cadastrar e alterar classes, alunos e mandatos DESTA congregação, e lançar o domingo? */
  canWrite(congregationId: CongregationId): boolean;
  /** Pode fechar e reabrir o domingo desta congregação? */
  canClose(congregationId: CongregationId): boolean;
  /** Vê o caixa da EBD desta congregação? (`cash-read`: quem cuida da EBD e o Tesoureiro.) */
  canReadCash(congregationId: CongregationId): boolean;
}

/** Porta para o módulo `organization` (ADR 0001). `null` = não existe NESTA igreja. */
export interface CongregationDirectory {
  statusOf(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<'ACTIVE' | 'INACTIVE' | null>;
}

/** O mínimo de um membro: nome e congregação (ADR 0025, item 2). Sem contato nem endereço. */
export interface MemberInfo {
  id: string;
  fullName: string;
  congregationId: CongregationId;
}

/**
 * Porta para o módulo `members` (ADR 0001): a EBD guarda só o id do membro e pergunta por aqui. Membro anonimizado nunca
 * aparece. Revela nomes: quem chama registra a leitura na trilha ANTES de devolver (ADR 0013).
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
