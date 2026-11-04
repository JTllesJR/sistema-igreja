import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateProductRequest,
  CreateSupplyRequest,
  RecordMovementRequest,
  UpdateProductRequest,
  UpdateSupplyRequest,
} from '@igreja/contracts';
import { useSearchParams } from 'react-router';
import { useApis } from '../api/context';

export const CANTEEN_KEY = ['canteen'] as const;

/**
 * Em qual congregação a pessoa está na Cantina: a da URL (`?congregacao=`), senão a sede, senão a primeira. A lista vem
 * da própria Cantina (quem só tem a Cantina não lê congregações, ADR 0027).
 */
export function useCanteenCongregation() {
  const { canteen } = useApis();
  const [params, setParams] = useSearchParams();
  const query = useQuery({
    queryKey: [...CANTEEN_KEY, 'congregations'],
    queryFn: () => canteen.congregations(),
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

export function useStock(congregationId: string | null) {
  const { canteen } = useApis();
  return useQuery({
    queryKey: [...CANTEEN_KEY, 'stock', congregationId],
    queryFn: () => canteen.stock(congregationId!),
    enabled: congregationId !== null,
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
  };
}
