import type {
  CurrentUser,
  Entry,
  EntryKind,
  EntryStatus,
  RecordIncomeRequest,
  RequestExpenseRequest,
  RequestOpeningBalanceRequest,
} from '@igreja/contracts';
import { hasPermission } from '../auth/permissions';
import type { FieldErrors } from '../congregations/form';
import { parseMoney } from '../ui/money';

/*
 * Regras de TELA do financeiro (ADR 0021, seção 6): o que mostrar e como converter o formulário. São espelho das regras
 * da API (ADR 0015) só para não oferecer o que ela vai recusar; quem decide é sempre a API.
 */

export const STATUS_LABELS: Readonly<Record<EntryStatus, string>> = {
  PENDING: 'Aguardando a sede',
  CONFIRMED: 'Confirmado',
  REJECTED: 'Recusado',
  CANCELLED: 'Cancelado',
};

export const STATUS_TONES = {
  PENDING: 'wait',
  CONFIRMED: 'done',
  REJECTED: 'alert',
  CANCELLED: 'neutral',
} as const satisfies Record<EntryStatus, string>;

export const KIND_LABELS: Readonly<Record<EntryKind, string>> = {
  ORDINARY: 'Lançamento',
  OPENING_BALANCE: 'Saldo inicial',
  TRANSFER: 'Repasse',
  REVERSAL: 'Estorno',
};

/** Estornar: só o que está CONFIRMADO, comum ou saldo inicial, sem estorno ativo, por quem lança na congregação. */
export function canReverse(user: CurrentUser, entry: Entry): boolean {
  return (
    entry.status === 'CONFIRMED' &&
    (entry.kind === 'ORDINARY' || entry.kind === 'OPENING_BALANCE') &&
    entry.reversedBy === null &&
    hasPermission(user, 'finance:write', entry.congregationId)
  );
}

/** Cancelar: só o que ainda está PENDENTE, por quem pediu ou por quem lança na congregação. */
export function canCancel(user: CurrentUser, entry: Entry): boolean {
  return (
    entry.status === 'PENDING' &&
    (entry.requestedBy === user.id ||
      hasPermission(user, 'finance:write', entry.congregationId))
  );
}

/** Hoje, no fuso de quem usa, como dia ("2026-10-25"). Nunca `toISOString()`: à noite, no Brasil, já seria amanhã. */
export function today(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** O formulário de um lançamento como a pessoa o preenche: tudo texto, inclusive o valor. */
export interface EntryForm {
  accountId: string;
  categoryId: string;
  amount: string;
  occurredOn: string;
  description: string;
  memberId: string;
}

export const emptyEntryForm = (day = today()): EntryForm => ({
  accountId: '',
  categoryId: '',
  amount: '',
  occurredOn: day,
  description: '',
  memberId: '',
});

/**
 * Confere cedo o que dá para conferir sem a API: obrigatórios, valor (em centavos, estrito) e data. A data no futuro, o
 * saldo e a categoria do sentido certo são regras da API, que responde com a mensagem. As chaves são as mesmas que a API
 * usa em `errors[].path` (`amountCents`), para o erro do servidor cair no mesmo campo.
 */
export function validateEntry(
  form: EntryForm,
  options: { needsCategory: boolean },
): FieldErrors {
  const errors: FieldErrors = {};
  if (form.accountId === '') errors['accountId'] = 'Escolha a conta.';
  if (options.needsCategory && form.categoryId === '') {
    errors['categoryId'] = 'Escolha a categoria.';
  }
  if (parseMoney(form.amount) === null) {
    errors['amountCents'] =
      form.amount.trim() === ''
        ? 'Informe o valor.'
        : 'Valor inválido. Use o formato 1.234,56.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.occurredOn)) {
    errors['occurredOn'] = 'Informe a data.';
  } else if (form.occurredOn > today()) {
    errors['occurredOn'] = 'A data não pode ser no futuro.';
  }
  if (form.description.length > 300) {
    errors['description'] = 'Use no máximo 300 caracteres.';
  }
  return errors;
}

const optionalText = (text: string) =>
  text.trim() === '' ? null : text.trim();

/** Só chame depois de `validateEntry` sem erros: o valor já foi conferido. */
export function toIncomeRequest(form: EntryForm): RecordIncomeRequest {
  return {
    accountId: form.accountId,
    categoryId: form.categoryId,
    amountCents: parseMoney(form.amount)!,
    occurredOn: form.occurredOn,
    description: optionalText(form.description),
    memberId: form.memberId === '' ? null : form.memberId,
  };
}

export function toExpenseRequest(form: EntryForm): RequestExpenseRequest {
  const { memberId: _member, ...income } = toIncomeRequest(form);
  return income;
}

export function toOpeningBalanceRequest(
  form: EntryForm,
): RequestOpeningBalanceRequest {
  return {
    accountId: form.accountId,
    amountCents: parseMoney(form.amount)!,
    occurredOn: form.occurredOn,
    description: optionalText(form.description),
  };
}
