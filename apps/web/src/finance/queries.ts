import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  CreateAccountRequest,
  CreateCategoryRequest,
  DashboardQuery,
  ListEntriesQuery,
  RecordIncomeRequest,
  RequestExpenseRequest,
  RequestOpeningBalanceRequest,
  RequestReversalRequest,
  RequestTransferRequest,
  UpdateAccountRequest,
  UpdateCategoryRequest,
} from '@igreja/contracts';
import { useApis } from '../api/context';

/** Toda mutação do financeiro invalida tudo sob esta chave: saldos, listas e contas andam juntos. */
export const FINANCE_KEY = ['finance'] as const;

export function useAccounts(includeArchived = false) {
  const { finance } = useApis();
  return useQuery({
    queryKey: [...FINANCE_KEY, 'accounts', includeArchived],
    queryFn: () => finance.accounts(includeArchived),
  });
}

export function useCategories(includeArchived = false) {
  const { finance } = useApis();
  return useQuery({
    queryKey: [...FINANCE_KEY, 'categories', includeArchived],
    queryFn: () => finance.categories(includeArchived),
  });
}

export function useEntries(query: ListEntriesQuery) {
  const { finance } = useApis();
  return useQuery({
    queryKey: [...FINANCE_KEY, 'entries', query],
    queryFn: () => finance.entries(query),
    placeholderData: keepPreviousData,
    // A lista pode revelar quem contribuiu (leitura auditada): sem cache "fresco", descartada logo.
    staleTime: 0,
    gcTime: 60_000,
  });
}

/** Busca de contribuinte para a nova entrada. Só pergunta a partir de 2 letras (cada busca é uma leitura auditada). */
export function useContributorSearch(term: string, enabled: boolean) {
  const { finance } = useApis();
  const search = term.trim();
  return useQuery({
    queryKey: [...FINANCE_KEY, 'contributors', search],
    queryFn: () => finance.searchContributors(search),
    enabled: enabled && search.length >= 2,
    staleTime: 0,
    gcTime: 30_000,
  });
}

/**
 * Ids de usuário -> nome (ou o e-mail, para quem ainda não tem nome), em UMA chamada por tela (ADR 0020, até 50). Ids repetidos ou fora de ordem dão a mesma chave,
 * então a mesma página não pergunta duas vezes. Enquanto não chega (ou sem permissão), devolve um mapa vazio.
 */
export function useUserNames(ids: readonly string[]) {
  const { users } = useApis();
  const unique = [...new Set(ids)].sort().slice(0, 50);
  const query = useQuery({
    queryKey: ['users', 'directory', unique],
    queryFn: () => users.directory(unique),
    enabled: unique.length > 0,
    staleTime: 5 * 60_000,
  });
  return new Map(
    (query.data ?? []).map((entry) => [entry.id, entry.name ?? entry.email]),
  );
}

/** A fila da sede. `enabled: false` para quem não aprova na sede (a API recusaria). */
export function useApprovals(enabled: boolean) {
  const { finance } = useApis();
  return useQuery({
    queryKey: [...FINANCE_KEY, 'approvals'],
    queryFn: () => finance.approvals(0),
    enabled,
    staleTime: 0,
    gcTime: 60_000,
  });
}

export function useTransferDestinations(fromAccountId: string) {
  const { finance } = useApis();
  return useQuery({
    queryKey: [...FINANCE_KEY, 'transfer-destinations', fromAccountId],
    queryFn: () => finance.transferDestinations(fromAccountId),
    enabled: fromAccountId !== '',
  });
}

export function useDashboard(query: DashboardQuery) {
  const { finance } = useApis();
  return useQuery({
    queryKey: [...FINANCE_KEY, 'dashboard', query],
    queryFn: () => finance.dashboard(query),
    placeholderData: keepPreviousData,
  });
}

/** Extrato de um membro: cada abertura é uma leitura registrada na trilha, então não repete sozinho nem fica em cache. */
export function useContributions(memberId: string, since: string | undefined) {
  const { finance } = useApis();
  return useQuery({
    queryKey: [...FINANCE_KEY, 'contributions', memberId, since],
    queryFn: () => finance.contributions(memberId, since),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
    gcTime: 60_000,
  });
}

export function useFinanceMutations() {
  const { finance } = useApis();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: FINANCE_KEY });

  return {
    createAccount: useMutation({
      mutationFn: (request: CreateAccountRequest) =>
        finance.createAccount(request),
      onSuccess: refresh,
    }),
    updateAccount: useMutation({
      mutationFn: (input: { id: string; request: UpdateAccountRequest }) =>
        finance.updateAccount(input.id, input.request),
      onSuccess: refresh,
    }),
    createCategory: useMutation({
      mutationFn: (request: CreateCategoryRequest) =>
        finance.createCategory(request),
      onSuccess: refresh,
    }),
    updateCategory: useMutation({
      mutationFn: (input: { id: string; request: UpdateCategoryRequest }) =>
        finance.updateCategory(input.id, input.request),
      onSuccess: refresh,
    }),
    createDefaultCategories: useMutation({
      mutationFn: () => finance.createDefaultCategories(),
      onSuccess: refresh,
    }),
    recordIncome: useMutation({
      mutationFn: (request: RecordIncomeRequest) =>
        finance.recordIncome(request),
      onSuccess: refresh,
    }),
    requestExpense: useMutation({
      mutationFn: (request: RequestExpenseRequest) =>
        finance.requestExpense(request),
      onSuccess: refresh,
    }),
    requestOpeningBalance: useMutation({
      mutationFn: (request: RequestOpeningBalanceRequest) =>
        finance.requestOpeningBalance(request),
      onSuccess: refresh,
    }),
    requestReversal: useMutation({
      mutationFn: (input: { id: string; request: RequestReversalRequest }) =>
        finance.requestReversal(input.id, input.request),
      onSuccess: refresh,
    }),
    cancel: useMutation({
      mutationFn: (id: string) => finance.cancel(id),
      onSuccess: refresh,
    }),
    approve: useMutation({
      mutationFn: (id: string) => finance.approve(id),
      onSuccess: refresh,
    }),
    reject: useMutation({
      mutationFn: (input: { id: string; note: string }) =>
        finance.reject(input.id, { note: input.note }),
      onSuccess: refresh,
    }),
    requestTransfer: useMutation({
      mutationFn: (request: RequestTransferRequest) =>
        finance.requestTransfer(request),
      onSuccess: refresh,
    }),
  };
}
