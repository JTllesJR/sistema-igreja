import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CanteenPeriod,
  CashEntryRequest,
  CloseRegisterRequest,
  CreateCanteenCategoryRequest,
  CreateCanteenCustomerRequest,
  CreateCanteenOrderRequest,
  ReceiveCanteenOrderRequest,
  UpdateCanteenOrderRequest,
  SaveCanteenCustomerRequest,
  CreateProductRequest,
  CreateSupplyRequest,
  CreditLimitRequest,
  OpenRegisterRequest,
  ReceivePaymentRequest,
  RecordMovementRequest,
  SellRequest,
  UpdateCanteenCategoryRequest,
  UpdateProductRequest,
  UpdateSupplyRequest,
} from '@igreja/contracts';
import { useSearchParams } from 'react-router';
import { useApis } from '../api/context';

export const CANTEEN_KEY = ['canteen'] as const;

/** Nomes de membros (fiado): não guardar em cache nem buscar de novo sozinho; cada leitura vai para a trilha. */
const SENSITIVE = {
  staleTime: 0,
  gcTime: 60_000,
  retry: false,
  refetchOnWindowFocus: false,
} as const;

/**
 * Em qual congregação a pessoa está na Cantina: a da URL (`?congregacao=`), senão a sede, senão a primeira. A lista vem
 * da própria Cantina (quem só tem a Cantina não lê congregações, ADR 0027).
 */
export function useCanteenCongregation(which: 'read' | 'cash' = 'read') {
  const { canteen } = useApis();
  const [params, setParams] = useSearchParams();
  const query = useQuery({
    queryKey: [...CANTEEN_KEY, 'congregations', which],
    queryFn: () => canteen.congregations(which),
  });
  const options = [...(query.data ?? [])].sort(
    (a, b) => Number(b.isHeadquarters) - Number(a.isHeadquarters),
  );
  const wanted = params.get('congregacao');
  const selected = options.find((c) => c.id === wanted) ?? options[0] ?? null;
  return {
    loading: query.isPending,
    options,
    selected,
    select: (id: string) => setParams({ congregacao: id }),
  };
}

export function useProducts(congregationId: string | null) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'products', congregationId],
    queryFn: () => canteen.products(congregationId!),
    enabled: congregationId !== null,
  });
}

/** Os clientes da Cantina (ADR 0033), com a busca por nome. Leitura auditada no servidor. */
export function useCustomers(congregationId: string | null, search: string) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'customers', congregationId, search],
    queryFn: () => canteen.customers(congregationId!, search),
    enabled: congregationId !== null,
  });
}

/** A busca única de quem compra (membros e clientes), a partir de 2 letras. */
export function useBuyerSearch(congregationId: string | null, search: string) {
  const { canteen } = useApis();
  const term = search.trim();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'buyers', congregationId, term],
    queryFn: () => canteen.buyers(congregationId!, term),
    enabled: congregationId !== null && term.length >= 2,
  });
}

/** Os pedidos abertos, ou os recebidos num dia (ADR 0033). */
export function useOrders(
  congregationId: string | null,
  view: 'open' | 'received',
  date: string,
) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'orders', congregationId, view, date],
    queryFn: () =>
      canteen.orders(
        view === 'open'
          ? { congregationId: congregationId!, view }
          : { congregationId: congregationId!, view, date },
      ),
    enabled: congregationId !== null,
  });
}

/** Os pedidos abertos (a bolinha e a tela inicial): quantos, quanto e o mais antigo. Confere de novo a cada minuto e ao voltar para a tela. */
export function useOpenOrdersCount(congregationId: string | null) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'orders-count', congregationId],
    queryFn: () => canteen.openOrders(congregationId!),
    enabled: congregationId !== null,
    refetchInterval: 60_000,
  });
}

/** As categorias do cardápio (ADR 0033), na ordem das abas. */
export function useCategories(congregationId: string | null) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'categories', congregationId],
    queryFn: () => canteen.categories(congregationId!),
    enabled: congregationId !== null,
  });
}

export function useStock(congregationId: string | null) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'stock', congregationId],
    queryFn: () => canteen.stock(congregationId!),
    enabled: congregationId !== null,
  });
}

/** O caixa do dia `date` (a data do celular). Traz nomes do fiado: sem cache longo. */
export function useRegister(congregationId: string | null, date: string) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'register', congregationId, date],
    queryFn: () => canteen.register(congregationId!, date),
    enabled: congregationId !== null,
    ...SENSITIVE,
  });
}

/** Busca do cliente do fiado: mesma forma do `useMemberSearch` da EBD, para servir no `MemberSearch`. */
export function useCanteenMemberSearch(
  congregationId: string,
  term: string,
  enabled: boolean,
) {
  const { canteen } = useApis();
  const search = term.trim();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'members', congregationId, search],
    queryFn: () => canteen.searchMembers(congregationId, search),
    enabled: enabled && search.length >= 2,
    ...SENSITIVE,
  });
}

export function useDebtors(congregationId: string | null) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'debtors', congregationId],
    queryFn: () => canteen.debtors(congregationId!),
    enabled: congregationId !== null,
    ...SENSITIVE,
  });
}

export function useMemberCredit(
  congregationId: string | null,
  memberId: string | null,
) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'credit', congregationId, memberId],
    queryFn: () => canteen.memberCredit(congregationId!, memberId!),
    enabled: congregationId !== null && memberId !== null,
    ...SENSITIVE,
  });
}

/** O histórico dos caixas do período (a consulta do Tesoureiro): sem nomes de membros. */
export function useRegisters(period: CanteenPeriod | null) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'registers', period],
    queryFn: () => canteen.registers(period!),
    enabled: period !== null,
  });
}

export function useSalesReport(period: CanteenPeriod | null) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'report', period],
    queryFn: () => canteen.salesReport(period!),
    enabled: period !== null,
  });
}

/** Mutações; cada uma invalida toda a Cantina. */
export function useCanteenMutations() {
  const { canteen } = useApis();
  const queryClient = useQueryClient();
  const on = {
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CANTEEN_KEY }),
  };
  return {
    createProduct: useMutation({
      mutationFn: (r: CreateProductRequest) => canteen.createProduct(r),
      ...on,
    }),
    updateProduct: useMutation({
      mutationFn: (i: { id: string; request: UpdateProductRequest }) =>
        canteen.updateProduct(i.id, i.request),
      ...on,
    }),
    createOrder: useMutation({
      mutationFn: (r: CreateCanteenOrderRequest) => canteen.createOrder(r),
      ...on,
    }),
    updateOrder: useMutation({
      mutationFn: (i: { id: string; request: UpdateCanteenOrderRequest }) =>
        canteen.updateOrder(i.id, i.request),
      ...on,
    }),
    cancelOrder: useMutation({
      mutationFn: (id: string) => canteen.cancelOrder(id),
      ...on,
    }),
    receiveOrder: useMutation({
      mutationFn: (i: { id: string; request: ReceiveCanteenOrderRequest }) =>
        canteen.receiveOrder(i.id, i.request),
      ...on,
    }),
    createCustomer: useMutation({
      mutationFn: (r: CreateCanteenCustomerRequest) =>
        canteen.createCustomer(r),
      ...on,
    }),
    updateCustomer: useMutation({
      mutationFn: (i: { id: string; request: SaveCanteenCustomerRequest }) =>
        canteen.updateCustomer(i.id, i.request),
      ...on,
    }),
    deleteCustomer: useMutation({
      mutationFn: (id: string) => canteen.deleteCustomer(id),
      ...on,
    }),
    createCategory: useMutation({
      mutationFn: (r: CreateCanteenCategoryRequest) =>
        canteen.createCategory(r),
      ...on,
    }),
    updateCategory: useMutation({
      mutationFn: (i: { id: string; request: UpdateCanteenCategoryRequest }) =>
        canteen.updateCategory(i.id, i.request),
      ...on,
    }),
    deleteCategory: useMutation({
      mutationFn: (id: string) => canteen.deleteCategory(id),
      ...on,
    }),
    changeProductPhoto: useMutation({
      mutationFn: (i: { id: string; photo: Blob }) =>
        canteen.changeProductPhoto(i.id, i.photo),
      ...on,
    }),
    removeProductPhoto: useMutation({
      mutationFn: (id: string) => canteen.removeProductPhoto(id),
      ...on,
    }),
    createSupply: useMutation({
      mutationFn: (r: CreateSupplyRequest) => canteen.createSupply(r),
      ...on,
    }),
    updateSupply: useMutation({
      mutationFn: (i: { id: string; request: UpdateSupplyRequest }) =>
        canteen.updateSupply(i.id, i.request),
      ...on,
    }),
    recordMovement: useMutation({
      mutationFn: (r: RecordMovementRequest) => canteen.recordMovement(r),
      ...on,
    }),
    removeMovement: useMutation({
      mutationFn: (id: string) => canteen.removeMovement(id),
      ...on,
    }),
    openRegister: useMutation({
      mutationFn: (r: OpenRegisterRequest) => canteen.openRegister(r),
      ...on,
    }),
    sell: useMutation({
      mutationFn: (r: SellRequest) => canteen.sell(r),
      ...on,
    }),
    cancelSale: useMutation({
      mutationFn: (i: { id: string; reason: string }) =>
        canteen.cancelSale(i.id, i.reason),
      ...on,
    }),
    receivePayment: useMutation({
      mutationFn: (r: ReceivePaymentRequest) => canteen.receivePayment(r),
      ...on,
    }),
    cancelPayment: useMutation({
      mutationFn: (i: { id: string; reason: string }) =>
        canteen.cancelPayment(i.id, i.reason),
      ...on,
    }),
    setCreditLimit: useMutation({
      mutationFn: (r: CreditLimitRequest) => canteen.setCreditLimit(r),
      ...on,
    }),
    recordCashEntry: useMutation({
      mutationFn: (r: CashEntryRequest) => canteen.recordCashEntry(r),
      ...on,
    }),
    reverseCashEntry: useMutation({
      mutationFn: (i: { id: string; reason: string }) =>
        canteen.reverseCashEntry(i.id, i.reason),
      ...on,
    }),
    closeRegister: useMutation({
      mutationFn: (i: { sessionId: string; request: CloseRegisterRequest }) =>
        canteen.closeRegister(i.sessionId, i.request),
      ...on,
    }),
  };
}
