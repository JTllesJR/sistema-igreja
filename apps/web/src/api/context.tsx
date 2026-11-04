import { createContext, useContext, type ReactNode } from 'react';
import type { AccountApi } from '../account/api';
import type { CanteenApi } from '../canteen/api';
import type { AuditApi } from '../audit/api';
import type { CalendarApi } from '../calendar/api';
import type { CongregationsApi } from '../congregations/api';
import type { FinanceApi } from '../finance/api';
import type { MembersApi } from '../members/api';
import type { SundaySchoolApi } from '../sunday-school/api';
import type { UsersApi } from '../users/api';

/** Os clientes da API que as telas usam. Montados em `main.tsx` (e substituíveis por falsos nos testes). */
export interface Apis {
  congregations: CongregationsApi;
  members: MembersApi;
  users: UsersApi;
  account: AccountApi;
  finance: FinanceApi;
  audit: AuditApi;
  calendar: CalendarApi;
  sundaySchool: SundaySchoolApi;
  canteen: CanteenApi;
}

const ApiContext = createContext<Apis | null>(null);

export function ApiProvider({
  apis,
  children,
}: {
  apis: Apis;
  children: ReactNode;
}) {
  return <ApiContext.Provider value={apis}>{children}</ApiContext.Provider>;
}

export function useApis(): Apis {
  const apis = useContext(ApiContext);
  if (!apis) throw new Error('useApis fora do ApiProvider.');
  return apis;
}
