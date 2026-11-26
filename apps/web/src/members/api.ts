import {
  importMembersResponseSchema,
  importPreviewResponseSchema,
  memberCreatedSchema,
  memberDetailSchema,
  memberListResponseSchema,
  memberStatsResponseSchema,
  type ChangeMemberStatusRequest,
  type ImportMembersRequest,
  type ImportMembersResponse,
  type ImportPreviewResponse,
  type ListMembersQuery,
  type MemberCreated,
  type MemberDetail,
  type MemberListResponse,
  type MemberStatsResponse,
  type RecordMemberEventRequest,
  type RegisterMemberRequest,
  type TransferMemberRequest,
  type UpdateMemberRequest,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';

export interface MembersApi {
  list(query: ListMembersQuery): Promise<MemberListResponse>;
  /** Só números, por situação e congregação (a API registra a consulta na trilha). */
  stats(): Promise<MemberStatsResponse>;
  detail(id: string): Promise<MemberDetail>;
  create(request: RegisterMemberRequest): Promise<MemberCreated>;
  update(id: string, request: UpdateMemberRequest): Promise<void>;
  changeStatus(id: string, request: ChangeMemberStatusRequest): Promise<void>;
  transfer(id: string, request: TransferMemberRequest): Promise<void>;
  recordEvent(id: string, request: RecordMemberEventRequest): Promise<void>;
  anonymize(id: string): Promise<void>;
  /** Importação por planilha (ADR 0031): valida as linhas sem gravar. */
  importPreview(request: ImportMembersRequest): Promise<ImportPreviewResponse>;
  /** Grava tudo ou nada; com qualquer linha errada, ApiError 422 `members.import_has_errors`. */
  importMembers(request: ImportMembersRequest): Promise<ImportMembersResponse>;
}

/** Só inclui na URL o que foi informado (nada de `?search=undefined`). */
export function toQueryString(query: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
}

export function createMembersApi(api: AuthorizedApi): MembersApi {
  const path = (id: string, suffix = '') =>
    `/members/${encodeURIComponent(id)}${suffix}`;
  const send = (url: string, method: string, body?: unknown) =>
    api.request<void>(
      url,
      body === undefined ? { method } : { method, body },
      null,
    );

  return {
    list: (query) =>
      api.request(
        `/members${toQueryString(query)}`,
        { method: 'GET' },
        memberListResponseSchema,
      ),
    stats: () =>
      api.request(
        '/members/stats',
        { method: 'GET' },
        memberStatsResponseSchema,
      ),
    detail: (id) =>
      api.request(path(id), { method: 'GET' }, memberDetailSchema),
    importPreview: (request) =>
      api.request(
        '/members/import/preview',
        { method: 'POST', body: request },
        importPreviewResponseSchema,
      ),
    importMembers: (request) =>
      api.request(
        '/members/import',
        { method: 'POST', body: request },
        importMembersResponseSchema,
      ),
    create: (request) =>
      api.request(
        '/members',
        { method: 'POST', body: request },
        memberCreatedSchema,
      ),
    update: (id, request) => send(path(id), 'PATCH', request),
    changeStatus: (id, request) => send(path(id, '/status'), 'POST', request),
    transfer: (id, request) => send(path(id, '/transfer'), 'POST', request),
    recordEvent: (id, request) => send(path(id, '/history'), 'POST', request),
    anonymize: (id) => send(path(id, '/anonymize'), 'POST'),
  };
}
