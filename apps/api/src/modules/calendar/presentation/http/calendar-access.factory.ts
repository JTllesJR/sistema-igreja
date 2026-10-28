import type { CongregationId } from '../../../../shared/domain/identifiers.js';
// Só a API pública do módulo `identity-access` (ADR 0001).
import {
  type AccessPolicy,
  Permission,
} from '../../../identity-access/index.js';
import type { CalendarAccess } from '../../application/calendar-access.js';
import { CALENDAR_READ, CALENDAR_WRITE } from '../../calendar.permissions.js';

const read = Permission.of(CALENDAR_READ);
const write = Permission.of(CALENDAR_WRITE);

/** Traduz a política do usuário (do `identity-access`) para o que os casos de uso da agenda precisam saber. */
export function calendarAccessFrom(policy: AccessPolicy): CalendarAccess {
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
  };
}
