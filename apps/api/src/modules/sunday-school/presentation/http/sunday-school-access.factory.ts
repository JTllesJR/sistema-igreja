import type { CongregationId } from '../../../../shared/domain/identifiers.js';
// Só a API pública do módulo `identity-access` (ADR 0001).
import {
  type AccessPolicy,
  Permission,
} from '../../../identity-access/index.js';
import type { SundaySchoolAccess } from '../../application/ports.js';
import {
  SUNDAY_SCHOOL_CASH_READ,
  SUNDAY_SCHOOL_CLOSE,
  SUNDAY_SCHOOL_READ,
  SUNDAY_SCHOOL_WRITE,
} from '../../sunday-school.permissions.js';

const read = Permission.of(SUNDAY_SCHOOL_READ);
const write = Permission.of(SUNDAY_SCHOOL_WRITE);
const close = Permission.of(SUNDAY_SCHOOL_CLOSE);
const cashRead = Permission.of(SUNDAY_SCHOOL_CASH_READ);

/** Traduz a política do usuário (do `identity-access`) para o que os casos de uso da EBD precisam saber. */
export function sundaySchoolAccessFrom(
  policy: AccessPolicy,
): SundaySchoolAccess {
  return {
    readableCongregations(): readonly CongregationId[] | null {
      const scope = policy.scopeFor(read);
      switch (scope.kind) {
        case 'ORGANIZATION':
          return null;
        case 'CONGREGATIONS':
          return scope.congregationIds;
        case 'NONE':
          return [];
      }
    },
    canRead: (congregationId) => policy.can(read, congregationId),
    canWrite: (congregationId) => policy.can(write, congregationId),
    canClose: (congregationId) => policy.can(close, congregationId),
    canReadCash: (congregationId) => policy.can(cashRead, congregationId),
  };
}
