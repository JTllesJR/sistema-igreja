import type { ListAuditQuery } from '@igreja/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useApis } from '../api/context';

const PAGE_SIZE = 50;

/**
 * A trilha em páginas por cursor ("Carregar mais"). Cada página é, ela mesma, registrada na trilha (ADR 0017): nada de
 * repetir sozinho nem de recarregar ao voltar para a aba.
 */
export function useAuditTrail(query: ListAuditQuery) {
  const { audit } = useApis();
  return useInfiniteQuery({
    queryKey: ['audit', query],
    queryFn: ({ pageParam }) =>
      audit.list({
        ...query,
        limit: PAGE_SIZE,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
    gcTime: 60_000,
  });
}
