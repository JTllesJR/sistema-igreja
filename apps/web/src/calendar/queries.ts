import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  ConflictCheckRequest,
  EventRequest,
  OccurrenceChangeRequest,
  OccurrencesQuery,
} from '@igreja/contracts';
import { useApis } from '../api/context';

export const CALENDAR_KEY = ['calendar'] as const;

export function useOccurrences(query: OccurrencesQuery) {
  const { calendar } = useApis();
  return useQuery({
    queryKey: [...CALENDAR_KEY, 'occurrences', query],
    queryFn: () => calendar.occurrences(query),
    // Trocar de semana ou de filtro sem piscar a agenda.
    placeholderData: keepPreviousData,
  });
}

export function useCalendarEvent(id: string) {
  const { calendar } = useApis();
  return useQuery({
    queryKey: [...CALENDAR_KEY, 'event', id],
    queryFn: () => calendar.event(id),
  });
}

/** Mutações; cada uma invalida toda a agenda (as ocorrências de um evento repetido aparecem em vários períodos). */
export function useCalendarMutations() {
  const { calendar } = useApis();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: CALENDAR_KEY });

  return {
    create: useMutation({
      mutationFn: (request: EventRequest) => calendar.create(request),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: (input: { id: string; request: EventRequest }) =>
        calendar.update(input.id, input.request),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: string) => calendar.remove(id),
      onSuccess: refresh,
    }),
    changeOccurrence: useMutation({
      mutationFn: (input: {
        id: string;
        date: string;
        request: OccurrenceChangeRequest;
      }) => calendar.changeOccurrence(input.id, input.date, input.request),
      onSuccess: refresh,
    }),
    restoreOccurrence: useMutation({
      mutationFn: (input: { id: string; date: string }) =>
        calendar.restoreOccurrence(input.id, input.date),
      onSuccess: refresh,
    }),
    // Só pergunta: não muda nada, então não invalida o cache.
    conflicts: useMutation({
      mutationFn: (request: ConflictCheckRequest) =>
        calendar.conflicts(request),
    }),
  };
}
