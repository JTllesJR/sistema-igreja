import {
  accountSchema,
  categorySchema,
  contributorSchema,
  dashboardSchema,
  memberContributionsSchema,
  transferCreatedSchema,
  transferDestinationSchema,
  defaultCategoriesResultSchema,
  entryListResponseSchema,
  financeCreatedSchema,
  type Account,
  type Category,
  type Contributor,
  type Dashboard,
  type DashboardQuery,
  type MemberContributions,
  type RejectEntryRequest,
  type RequestTransferRequest,
  type TransferCreated,
  type TransferDestination,
  type CreateAccountRequest,
  type CreateCategoryRequest,
  type DefaultCategoriesResult,
  type EntryListResponse,
  type FinanceCreated,
  type ListEntriesQuery,
  type RecordIncomeRequest,
  type RequestExpenseRequest,
  type RequestOpeningBalanceRequest,
  type RequestReversalRequest,
  type UpdateAccountRequest,
  type UpdateCategoryRequest,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';
import { toQueryString } from '../members/api';

/** As rotas do financeiro que o Tesoureiro usa (fatia 1). Toda resposta passa pelo schema do contrato (ADR 0021). */
export interface FinanceApi {
  accounts(includeArchived: boolean): Promise<Account[]>;
  createAccount(request: CreateAccountRequest): Promise<FinanceCreated>;
  updateAccount(id: string, request: UpdateAccountRequest): Promise<void>;
  categories(includeArchived: boolean): Promise<Category[]>;
  createCategory(request: CreateCategoryRequest): Promise<FinanceCreated>;
  updateCategory(id: string, request: UpdateCategoryRequest): Promise<void>;
  createDefaultCategories(): Promise<DefaultCategoriesResult>;
  entries(query: ListEntriesQuery): Promise<EntryListResponse>;
  recordIncome(request: RecordIncomeRequest): Promise<FinanceCreated>;
  requestExpense(request: RequestExpenseRequest): Promise<FinanceCreated>;
  requestOpeningBalance(
    request: RequestOpeningBalanceRequest,
  ): Promise<FinanceCreated>;
  requestReversal(
    id: string,
    request: RequestReversalRequest,
  ): Promise<FinanceCreated>;
  cancel(id: string): Promise<void>;
  /** A fila da sede: só quem aprova na sede (senão, 403 `finance.approval_not_allowed`). */
  approvals(offset: number): Promise<EntryListResponse>;
  approve(id: string): Promise<void>;
  reject(id: string, request: RejectEntryRequest): Promise<void>;
  transferDestinations(fromAccountId: string): Promise<TransferDestination[]>;
  requestTransfer(request: RequestTransferRequest): Promise<TransferCreated>;
  dashboard(query: DashboardQuery): Promise<Dashboard>;
  /** Extrato de um membro: leitura AUDITADA (`finance:read-individual`). */
  contributions(memberId: string, since?: string): Promise<MemberContributions>;
  /** Busca mínima de quem contribuiu (só com `finance:read-individual`). */
  searchContributors(search: string): Promise<Contributor[]>;
}

export function createFinanceApi(api: AuthorizedApi): FinanceApi {
  const id = (value: string) => encodeURIComponent(value);
  const send = (url: string, method: string, body?: unknown) =>
    api.request<void>(
      url,
      body === undefined ? { method } : { method, body },
      null,
    );
  const create = (url: string, body?: unknown) =>
    api.request(
      url,
      body === undefined ? { method: 'POST' } : { method: 'POST', body },
      financeCreatedSchema,
    );

  return {
    accounts: (includeArchived) =>
      api.request(
        `/finance/accounts${toQueryString({ includeArchived: includeArchived || undefined })}`,
        { method: 'GET' },
        accountSchema.array(),
      ),
    createAccount: (request) => create('/finance/accounts', request),
    updateAccount: (accountId, request) =>
      send(`/finance/accounts/${id(accountId)}`, 'PATCH', request),
    categories: (includeArchived) =>
      api.request(
        `/finance/categories${toQueryString({ includeArchived: includeArchived || undefined })}`,
        { method: 'GET' },
        categorySchema.array(),
      ),
    createCategory: (request) => create('/finance/categories', request),
    updateCategory: (categoryId, request) =>
      send(`/finance/categories/${id(categoryId)}`, 'PATCH', request),
    createDefaultCategories: () =>
      api.request(
        '/finance/categories/defaults',
        { method: 'POST' },
        defaultCategoriesResultSchema,
      ),
    entries: (query) =>
      api.request(
        `/finance/entries${toQueryString(query)}`,
        { method: 'GET' },
        entryListResponseSchema,
      ),
    recordIncome: (request) => create('/finance/entries/income', request),
    requestExpense: (request) => create('/finance/entries/expenses', request),
    requestOpeningBalance: (request) =>
      create('/finance/entries/opening-balances', request),
    requestReversal: (entryId, request) =>
      create(`/finance/entries/${id(entryId)}/reversal`, request),
    cancel: (entryId) => send(`/finance/entries/${id(entryId)}/cancel`, 'POST'),
    approvals: (offset) =>
      api.request(
        `/finance/approvals${toQueryString({ limit: 100, offset })}`,
        { method: 'GET' },
        entryListResponseSchema,
      ),
    approve: (entryId) =>
      send(`/finance/entries/${id(entryId)}/approve`, 'POST'),
    reject: (entryId, request) =>
      send(`/finance/entries/${id(entryId)}/reject`, 'POST', request),
    transferDestinations: (fromAccountId) =>
      api.request(
        `/finance/transfer-destinations${toQueryString({ fromAccountId })}`,
        { method: 'GET' },
        transferDestinationSchema.array(),
      ),
    requestTransfer: (request) =>
      api.request(
        '/finance/entries/transfers',
        { method: 'POST', body: request },
        transferCreatedSchema,
      ),
    dashboard: (query) =>
      api.request(
        `/finance/dashboard${toQueryString(query)}`,
        { method: 'GET' },
        dashboardSchema,
      ),
    contributions: (memberId, since) =>
      api.request(
        `/finance/members/${id(memberId)}/contributions${toQueryString({ since })}`,
        { method: 'GET' },
        memberContributionsSchema,
      ),
    searchContributors: (search) =>
      api.request(
        `/finance/members/search${toQueryString({ search })}`,
        { method: 'GET' },
        contributorSchema.array(),
      ),
  };
}
