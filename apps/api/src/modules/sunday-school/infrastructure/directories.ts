import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
// Só as APIs públicas dos outros módulos (ADR 0001): nunca suas tabelas nem suas entidades.
import type { MemberQueries } from '../../members/index.js';
import type { OrganizationQueries } from '../../organization/index.js';
import type {
  CongregationDirectory,
  MemberDirectory,
  MemberInfo,
} from '../application/ports.js';

/** Adaptador (anti-corrupção) para a API pública do `organization`. */
export class OrganizationQueriesCongregationDirectory implements CongregationDirectory {
  constructor(private readonly queries: OrganizationQueries) {}

  async statusOf(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<'ACTIVE' | 'INACTIVE' | null> {
    const congregation = await this.queries.findCongregation(
      organizationId,
      congregationId,
    );
    return congregation?.status ?? null;
  }
}

/** Adaptador para a consulta mínima do `members` (a mesma que o `finance` usa, ADR 0015). */
export class MemberQueriesDirectory implements MemberDirectory {
  constructor(private readonly queries: MemberQueries) {}

  findMany(
    organizationId: OrganizationId,
    ids: readonly string[],
  ): Promise<MemberInfo[]> {
    return this.queries.findMany(organizationId, ids);
  }

  search(
    organizationId: OrganizationId,
    criteria: {
      congregationIds: readonly CongregationId[] | null;
      term: string | null;
      limit: number;
    },
  ): Promise<MemberInfo[]> {
    return this.queries.search(organizationId, criteria);
  }
}
