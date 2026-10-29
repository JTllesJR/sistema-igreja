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

/** O domingo de hoje, ou o último que passou ("2026-10-28", uma quarta, dá "2026-10-25"). Conta em UTC só como régua. */
export function lastSunday(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/** "04/10/2026". */
export const brDate = (iso: string) => iso.split('-').reverse().join('/');

/** O título EXATO que a igreja pediu (documento complementar, Relatório Dominical). */
export const reportTitle = (churchName: string, date: string) =>
  `Relatório da Escola Dominical da ${churchName}. Dia ${brDate(date)}.`;

/** A diferença para o domingo anterior, como se lê em voz alta: "+2", "−1", "=". */
export function delta(current: number, previous: number | undefined): string {
  if (previous === undefined) return '';
  const diff = current - previous;
  if (diff === 0) return '=';
  return diff > 0 ? `+${diff}` : `−${-diff}`;
}

/** O trimestre das revistas de um dia: "2026-10-28" → "2026-T4". */
export const quarterOf = (day: string) =>
  `${day.slice(0, 4)}-T${Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1}`;

/** O trimestre vizinho: `-1` o anterior, `1` o seguinte (a virada de ano incluída). */
export function shiftQuarter(quarter: string, step: -1 | 1): string {
  const index =
    Number(quarter.slice(0, 4)) * 4 + Number(quarter.slice(6)) - 1 + step;
  return `${Math.floor(index / 4)}-T${(index % 4) + 1}`;
}

/** "2026-T4" → "4º trimestre de 2026". */
export const quarterLabel = (quarter: string) =>
  `${quarter.slice(6)}º trimestre de ${quarter.slice(0, 4)}`;
