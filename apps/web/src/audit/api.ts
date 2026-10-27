import {
  auditPageSchema,
  type AuditPage,
  type ListAuditQuery,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';
import { toQueryString } from '../members/api';

export interface AuditApi {
  /** Do mais recente para o mais antigo; `cursor` (o `nextCursor` da página anterior) traz os mais antigos que ela. */
  list(query: ListAuditQuery): Promise<AuditPage>;
}

export function createAuditApi(api: AuthorizedApi): AuditApi {
  return {
    list: (query) =>
      api.request(
        `/audit${toQueryString(query)}`,
        { method: 'GET' },
        auditPageSchema,
      ),
  };
}
