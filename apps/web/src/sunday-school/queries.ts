import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateClassRequest,
  CreateStudentRequest,
  MoveStudentRequest,
  RecordCashRequest,
  RecordClassRequest,
  RecordMagazineRequest,
  ReverseCashRequest,
  StartTermRequest,
  UpdateClassRequest,
  UpdateGuestRequest,
} from '@igreja/contracts';
import { useApis } from '../api/context';

export const SUNDAY_SCHOOL_KEY = ['sunday-school'] as const;

// Nomes e telefones de alunos são dado pessoal: sem cache "fresco" (cada abertura é uma leitura, registrada) e descartados
// logo; nada de repetir sozinho (cada tentativa seria uma leitura a mais na trilha).
const SENSITIVE = {
  staleTime: 0,
  gcTime: 60_000,
  retry: false,
  refetchOnWindowFocus: false,
} as const;

/** `undefined` = de todas as congregações que a pessoa vê; `null` = ainda não se sabe qual (não pergunta). */
export function useClasses(congregationId: string | null | undefined) {
  const { sundaySchool } = useApis();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'classes', congregationId ?? 'all'],
    queryFn: () =>
      sundaySchool.classes(
        congregationId === undefined || congregationId === null
          ? {}
          : { congregationId },
      ),
    enabled: congregationId !== null,
  });
}

export function useStudents(congregationId: string | null) {
  const { sundaySchool } = useApis();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'students', congregationId],
    queryFn: () => sundaySchool.students({ congregationId: congregationId! }),
    enabled: congregationId !== null,
    ...SENSITIVE,
  });
}

export function useTerms(congregationId: string | null) {
  const { sundaySchool } = useApis();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'terms', congregationId],
    queryFn: () => sundaySchool.terms({ congregationId: congregationId! }),
    enabled: congregationId !== null,
    ...SENSITIVE,
  });
}

/** Busca de membros para escolher aluno, professor ou cargo. Cada busca vai para a trilha: só a partir de 2 letras. */
export function useMemberSearch(
  congregationId: string,
  term: string,
  enabled: boolean,
) {
  const { sundaySchool } = useApis();
  const search = term.trim();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'members', congregationId, search],
    queryFn: () => sundaySchool.searchMembers(congregationId, search),
    enabled: enabled && search.length >= 2,
    ...SENSITIVE,
  });
}

export function useLessons(congregationId: string | null) {
  const { sundaySchool } = useApis();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'lessons', congregationId],
    queryFn: () => sundaySchool.lessons(congregationId!),
    enabled: congregationId !== null,
  });
}

/** O domingo com a chamada: tem nomes de alunos (leitura registrada), então é tratado como dado sensível. */
export function useLesson(congregationId: string | null, date: string) {
  const { sundaySchool } = useApis();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'lesson', congregationId, date],
    queryFn: () => sundaySchool.lesson(congregationId!, date),
    enabled: congregationId !== null,
    ...SENSITIVE,
  });
}

export function useReport(congregationId: string | null, date: string) {
  const { sundaySchool } = useApis();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'report', congregationId, date],
    queryFn: () => sundaySchool.report(congregationId!, date),
    enabled: congregationId !== null,
    ...SENSITIVE,
  });
}

export function useCash(congregationId: string | null) {
  const { sundaySchool } = useApis();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'cash', congregationId],
    queryFn: () => sundaySchool.cash(congregationId!),
    enabled: congregationId !== null,
  });
}

export function useMagazines(congregationId: string | null, quarter: string) {
  const { sundaySchool } = useApis();
  return useQuery({
    queryKey: [...SUNDAY_SCHOOL_KEY, 'magazines', congregationId, quarter],
    queryFn: () => sundaySchool.magazines(congregationId!, quarter),
    enabled: congregationId !== null,
  });
}

/** Mutações; cada uma invalida toda a EBD (classes, alunos e mandatos se cruzam nas telas). */
export function useSundaySchoolMutations() {
  const { sundaySchool } = useApis();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: SUNDAY_SCHOOL_KEY });
  const on = { onSuccess: refresh };

  return {
    createClass: useMutation({
      mutationFn: (r: CreateClassRequest) => sundaySchool.createClass(r),
      ...on,
    }),
    updateClass: useMutation({
      mutationFn: (i: { id: string; request: UpdateClassRequest }) =>
        sundaySchool.updateClass(i.id, i.request),
      ...on,
    }),
    createStudent: useMutation({
      mutationFn: (r: CreateStudentRequest) => sundaySchool.createStudent(r),
      ...on,
    }),
    updateGuest: useMutation({
      mutationFn: (i: { id: string; request: UpdateGuestRequest }) =>
        sundaySchool.updateGuest(i.id, i.request),
      ...on,
    }),
    moveStudent: useMutation({
      mutationFn: (i: { id: string; request: MoveStudentRequest }) =>
        sundaySchool.moveStudent(i.id, i.request),
      ...on,
    }),
    anonymizeStudent: useMutation({
      mutationFn: (id: string) => sundaySchool.anonymizeStudent(id),
      ...on,
    }),
    startTerm: useMutation({
      mutationFn: (r: StartTermRequest) => sundaySchool.startTerm(r),
      ...on,
    }),
    recordClass: useMutation({
      mutationFn: (i: {
        date: string;
        classId: string;
        request: RecordClassRequest;
      }) => sundaySchool.recordClass(i.date, i.classId, i.request),
      ...on,
    }),
    closeLesson: useMutation({
      mutationFn: (i: { congregationId: string; date: string }) =>
        sundaySchool.closeLesson(i.congregationId, i.date),
      ...on,
    }),
    reopenLesson: useMutation({
      mutationFn: (i: {
        congregationId: string;
        date: string;
        reason: string;
      }) => sundaySchool.reopenLesson(i.congregationId, i.date, i.reason),
      ...on,
    }),
    recordCash: useMutation({
      mutationFn: (r: RecordCashRequest) => sundaySchool.recordCash(r),
      ...on,
    }),
    reverseCash: useMutation({
      mutationFn: (i: { id: string; request: ReverseCashRequest }) =>
        sundaySchool.reverseCash(i.id, i.request),
      ...on,
    }),
    recordMagazine: useMutation({
      mutationFn: (r: RecordMagazineRequest) => sundaySchool.recordMagazine(r),
      ...on,
    }),
    removeMagazine: useMutation({
      mutationFn: (id: string) => sundaySchool.removeMagazine(id),
      ...on,
    }),
    endTerm: useMutation({
      mutationFn: (i: { id: string; until: string }) =>
        sundaySchool.endTerm(i.id, { until: i.until }),
      ...on,
    }),
  };
}
