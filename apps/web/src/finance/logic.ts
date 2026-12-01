import type {
  CurrentUser,
  Entry,
  EntryKind,
  EntryStatus,
  RecordIncomeRequest,
  RequestExpenseRequest,
  RequestOpeningBalanceRequest,
  RequestTransferRequest,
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
        : 'O valor precisa ser maior que zero e caber no limite de um lançamento.';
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

/** Um item da fila da sede: um pedido comum, ou as DUAS pernas de um repasse, que a sede decide juntas (ADR 0015, item 6). */
export interface ApprovalItem {
  /** O lançamento a mandar para `approve`/`reject` (qualquer perna serve: a API decide o par). */
  id: string;
  entries: Entry[];
  isTransfer: boolean;
}

/** Junta as pernas de cada repasse num item só, mantendo a ordem da fila (do mais recente para o mais antigo). */
export function groupApprovals(entries: readonly Entry[]): ApprovalItem[] {
  const items: ApprovalItem[] = [];
  const byTransfer = new Map<string, ApprovalItem>();
  for (const entry of entries) {
    const group =
      entry.transferId === null ? undefined : byTransfer.get(entry.transferId);
    if (group) {
      group.entries.push(entry);
      continue;
    }
    const item = {
      id: entry.id,
      entries: [entry],
      isTransfer: entry.transferId !== null,
    };
    if (entry.transferId !== null) byTransfer.set(entry.transferId, item);
    items.push(item);
  }
  // Saída antes da entrada: "sai daqui, entra ali".
  for (const item of items) {
    const order = (entry: Entry) => (entry.direction === 'OUT' ? 0 : 1);
    item.entries.sort((a, b) => order(a) - order(b));
  }
  return items;
}

/**
 * Decidir (aprovar ou recusar) um pedido: quem aprova NA SEDE, e nunca quem pediu (separação de funções; a API e o banco
 * também barram). Sem saber qual é a sede, não oferece.
 */
export function canDecide(
  user: CurrentUser,
  item: ApprovalItem,
  headquartersId: string | null,
): boolean {
  return (
    headquartersId !== null &&
    hasPermission(user, 'finance:approve', headquartersId) &&
    item.entries.every((entry) => entry.requestedBy !== user.id)
  );
}

/** O formulário de repasse: o do lançamento (sem categoria nem membro) mais a conta de destino. */
export interface TransferForm extends EntryForm {
  toAccountId: string;
}

export function validateTransfer(form: TransferForm): FieldErrors {
  const errors = validateEntry(form, { needsCategory: false });
  if (errors['accountId']) errors['fromAccountId'] = errors['accountId'];
  delete errors['accountId'];
  if (form.toAccountId === '')
    errors['toAccountId'] = 'Escolha a conta de destino.';
  return errors;
}

export function toTransferRequest(form: TransferForm): RequestTransferRequest {
  return {
    fromAccountId: form.accountId,
    toAccountId: form.toAccountId,
    amountCents: parseMoney(form.amount)!,
    occurredOn: form.occurredOn,
    description: optionalText(form.description),
  };
}

/** Como chamar um pedido na fila: "Saída" ou "Entrada" para o comum; o tipo para saldo inicial, repasse e estorno. */
export function requestLabel(entry: Entry): string {
  if (entry.kind !== 'ORDINARY') return KIND_LABELS[entry.kind];
  return entry.direction === 'OUT' ? 'Saída' : 'Entrada';
}
