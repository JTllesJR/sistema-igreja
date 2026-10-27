import {
  currentUserSchema,
  type ChangePasswordRequest,
  type CurrentUser,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';

export interface AccountApi {
  /** Troca a PRÓPRIA senha (a da pessoa logada). Responde 204. */
  changePassword(request: ChangePasswordRequest): Promise<void>;
  /** Muda o PRÓPRIO nome; devolve o usuário atual já com ele. */
  rename(name: string): Promise<CurrentUser>;
}

export function createAccountApi(api: AuthorizedApi): AccountApi {
  return {
    changePassword: (request) =>
      api.request<void>(
        '/auth/change-password',
        { method: 'POST', body: request },
        null,
      ),
    rename: (name) =>
      api.request(
        '/auth/me',
        { method: 'PATCH', body: { name } },
        currentUserSchema,
      ),
  };
}
