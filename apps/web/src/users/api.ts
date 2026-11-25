import {
  permissionDefinitionSchema,
  roleSchema,
  temporaryPasswordResponseSchema,
  userDirectoryEntrySchema,
  userSummarySchema,
  type CreateRoleRequest,
  type CreateUserRequest,
  type PermissionDefinition,
  type Role,
  type RoleAssignmentRequest,
  type TemporaryPasswordResponse,
  type UserDirectoryEntry,
  type UpdateRoleRequest,
  type UserSummary,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';

export interface UsersApi {
  list(): Promise<UserSummary[]>;
  roles(): Promise<Role[]>;
  /** O catálogo do que um papel personalizado pode receber (sem `*` nem gerir acessos, ADR 0019). */
  permissions(): Promise<PermissionDefinition[]>;
  createRole(request: CreateRoleRequest): Promise<Role>;
  updateRole(id: string, request: UpdateRoleRequest): Promise<Role>;
  deleteRole(id: string): Promise<void>;
  /** A resposta traz a senha temporária, que só existe aqui: quem chama a mostra e a descarta. */
  create(request: CreateUserRequest): Promise<TemporaryPasswordResponse>;
  assignRole(id: string, request: RoleAssignmentRequest): Promise<UserSummary>;
  revokeRole(id: string, request: RoleAssignmentRequest): Promise<UserSummary>;
  disable(id: string): Promise<UserSummary>;
  enable(id: string): Promise<UserSummary>;
  /** Liga a conta a uma ficha de membro, ou desliga com `null` (ADR 0026). */
  linkMember(id: string, memberId: string | null): Promise<UserSummary>;
  resetPassword(id: string): Promise<TemporaryPasswordResponse>;
  /** Troca ids por e-mails (ADR 0020): só os pedidos, até 50. Para mostrar quem pediu ou aprovou. */
  directory(ids: readonly string[]): Promise<UserDirectoryEntry[]>;
  /** A foto de perfil de um usuário da igreja (ADR 0029), em bytes. 404 se não tem. */
  photo(id: string): Promise<Blob>;
}

export function createUsersApi(api: AuthorizedApi): UsersApi {
  const path = (id: string, suffix: string) =>
    `/users/${encodeURIComponent(id)}${suffix}`;
  const post = <T>(
    url: string,
    schema: {
      safeParse(v: unknown): { success: true; data: T } | { success: false };
    },
    body?: unknown,
  ) =>
    api.request(
      url,
      body === undefined ? { method: 'POST' } : { method: 'POST', body },
      schema,
    );

  return {
    list: () =>
      api.request('/users', { method: 'GET' }, userSummarySchema.array()),
    roles: () => api.request('/roles', { method: 'GET' }, roleSchema.array()),
    permissions: () =>
      api.request(
        '/roles/permissions',
        { method: 'GET' },
        permissionDefinitionSchema.array(),
      ),
    createRole: (request) =>
      api.request('/roles', { method: 'POST', body: request }, roleSchema),
    updateRole: (id, request) =>
      api.request(
        `/roles/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: request },
        roleSchema,
      ),
    deleteRole: (id) =>
      api.request<void>(
        `/roles/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        null,
      ),
    directory: (ids) =>
      api.request(
        `/users/directory?ids=${ids.map(encodeURIComponent).join(',')}`,
        { method: 'GET' },
        userDirectoryEntrySchema.array(),
      ),
    photo: (id) =>
      api.request<Blob>(
        path(id, '/photo'),
        { method: 'GET', responseType: 'blob' },
        null,
      ),
    create: (request) =>
      post('/users', temporaryPasswordResponseSchema, request),
    assignRole: (id, request) =>
      post(path(id, '/assignments'), userSummarySchema, request),
    revokeRole: (id, request) =>
      post(path(id, '/assignments/revoke'), userSummarySchema, request),
    disable: (id) => post(path(id, '/disable'), userSummarySchema),
    enable: (id) => post(path(id, '/enable'), userSummarySchema),
    resetPassword: (id) =>
      post(path(id, '/reset-password'), temporaryPasswordResponseSchema),
    linkMember: (id, memberId) =>
      api.request(
        path(id, '/member'),
        { method: 'PUT', body: { memberId } },
        userSummarySchema,
      ),
  };
}
