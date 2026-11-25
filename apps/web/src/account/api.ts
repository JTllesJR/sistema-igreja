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
  /** Concluiu ou pulou o tutorial de primeiro acesso (ADR 0030): ele não abre mais sozinho, em nenhum aparelho. */
  seeTutorial(): Promise<CurrentUser>;
  /** Envia ou troca a PRÓPRIA foto (ADR 0029): a imagem já recortada pela tela. Devolve o usuário com o `photoId` novo. */
  changePhoto(photo: Blob): Promise<CurrentUser>;
  /** Tira a própria foto. Responde 204, com ou sem foto. */
  removePhoto(): Promise<void>;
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
    seeTutorial: () =>
      api.request('/auth/me/tutorial', { method: 'POST' }, currentUserSchema),
    changePhoto: (photo) => {
      const form = new FormData();
      form.append('photo', photo, 'foto');
      return api.request(
        '/auth/me/photo',
        { method: 'PUT', body: form },
        currentUserSchema,
      );
    },
    removePhoto: () =>
      api.request<void>('/auth/me/photo', { method: 'DELETE' }, null),
  };
}
