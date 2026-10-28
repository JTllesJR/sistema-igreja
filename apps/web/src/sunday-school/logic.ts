import type { TermRole, TermView } from '@igreja/contracts';

export type FieldErrors = Record<string, string>;

export const ROLE_LABELS: Readonly<Record<TermRole, string>> = {
  SUPERINTENDENT_1: '1º superintendente',
  SUPERINTENDENT_2: '2º superintendente',
  SUPERINTENDENT_3: '3º superintendente',
  SECRETARY: 'Secretário(a)',
  TEACHER: 'Professor(a)',
};

/** Os cargos da diretoria da EBD, na ordem em que o Relatório Dominical os lê (professor é por classe, à parte). */
export const OFFICE_ROLES: readonly TermRole[] = [
  'SUPERINTENDENT_1',
  'SUPERINTENDENT_2',
  'SUPERINTENDENT_3',
  'SECRETARY',
];

/** Vigente hoje? (`until` é o último dia, inclusive.) */
export const isActive = (term: TermView, today: string) =>
  term.from <= today && (term.until === null || term.until >= today);

/** Por cargo: quem está hoje (ou `null`) e os anteriores, do mais recente ao mais antigo. */
export function officeBoard(
  terms: readonly TermView[],
  today: string,
): { role: TermRole; current: TermView | null; past: TermView[] }[] {
  return OFFICE_ROLES.map((role) => {
    const ofRole = terms.filter((t) => t.role === role);
    return {
      role,
      current: ofRole.find((t) => isActive(t, today)) ?? null,
      past: ofRole
        .filter((t) => !isActive(t, today))
        .sort((a, b) => b.from.localeCompare(a.from)),
    };
  });
}

/** O formulário de aluno novo: membro (escolhido na busca) ou não membro (nome e telefone). */
export interface StudentForm {
  kind: 'MEMBER' | 'GUEST';
  memberId: string | null;
  name: string;
  phone: string;
  from: string;
}

/** Confere cedo o que dá sem a API. As chaves são as de `errors[].path` da API. */
export function validateStudent(form: StudentForm): FieldErrors {
  const errors: FieldErrors = {};
  if (form.kind === 'MEMBER' && form.memberId === null) {
    errors['memberId'] = 'Escolha o membro.';
  }
  if (form.kind === 'GUEST' && form.name.trim().length < 2) {
    errors['name'] = 'Informe o nome do aluno.';
  }
  if (form.kind === 'GUEST' && form.phone.trim() !== '') {
    const digits = form.phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      errors['phone'] = 'Informe o telefone com DDD.';
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.from)) {
    errors['from'] = 'Informe a data de início.';
  }
  return errors;
}
