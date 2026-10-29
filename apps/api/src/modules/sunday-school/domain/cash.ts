import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  ActorId,
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { collapseWhitespace } from '../../../shared/domain/text.js';
import { NotReversibleError } from './errors.js';
import type { CashEntryId } from './ids.js';
import type { Lesson } from './lesson.js';

/** O teto de um lançamento avulso: R$ 1 milhão, em centavos (só barra digitação absurda). */
export const MAX_CASH_CENTS = 100_000_000;

export type CashDirection = 'IN' | 'OUT';

function description(raw: string): string {
  const value = collapseWhitespace(raw);
  if (value.length < 2 || value.length > 200) {
    throw new ValidationError(
      'description',
      'Descreva o lançamento (de 2 a 200 caracteres).',
    );
  }
  return value;
}

/**
 * Lançamento avulso do caixa da EBD (ADR 0025, item 5): oferta avulsa (entrada) ou despesa (saída). Nunca se altera nem
 * se apaga: errou, estorna (um lançamento novo, de sentido contrário, que aponta para o original).
 */
export class CashEntry {
  private constructor(
    readonly id: CashEntryId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly date: CalendarDate,
    readonly direction: CashDirection,
    readonly amountCents: number,
    readonly description: string,
    /** O lançamento que este estorna; `null` se não é estorno. */
    readonly reversesId: CashEntryId | null,
    readonly createdBy: ActorId,
  ) {}

  static record(input: {
    id: CashEntryId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    date: CalendarDate;
    direction: CashDirection;
    amountCents: number;
    description: string;
    createdBy: ActorId;
  }): CashEntry {
    if (
      !Number.isInteger(input.amountCents) ||
      input.amountCents < 1 ||
      input.amountCents > MAX_CASH_CENTS
    ) {
      throw new ValidationError('amountCents', 'Informe o valor.');
    }
    return new CashEntry(
      input.id,
      input.organizationId,
      input.congregationId,
      input.date,
      input.direction,
      input.amountCents,
      description(input.description),
      null,
      input.createdBy,
    );
  }

  static restore(input: {
    id: CashEntryId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    date: CalendarDate;
    direction: CashDirection;
    amountCents: number;
    description: string;
    reversesId: CashEntryId | null;
    createdBy: ActorId;
  }): CashEntry {
    return new CashEntry(
      input.id,
      input.organizationId,
      input.congregationId,
      input.date,
      input.direction,
      input.amountCents,
      input.description,
      input.reversesId,
      input.createdBy,
    );
  }

  /** Quanto muda o saldo: entrada soma, saída subtrai. */
  get signedCents(): number {
    return this.direction === 'IN' ? this.amountCents : -this.amountCents;
  }

  /**
   * O estorno deste lançamento. `alreadyReversed`: outro estorno já aponta para ele. Não pode ser antes do original.
   */
  reverse(input: {
    id: CashEntryId;
    date: CalendarDate;
    reason: string;
    by: ActorId;
    alreadyReversed: boolean;
  }): CashEntry {
    if (this.reversesId !== null || input.alreadyReversed) {
      throw new NotReversibleError();
    }
    if (input.date.value < this.date.value) {
      throw new ValidationError(
        'date',
        'O estorno não pode ser antes do lançamento.',
      );
    }
    return new CashEntry(
      input.id,
      this.organizationId,
      this.congregationId,
      input.date,
      this.direction === 'IN' ? 'OUT' : 'IN',
      this.amountCents,
      description(`Estorno: ${input.reason}`),
      this.id,
      input.by,
    );
  }
}

/** Uma linha do extrato: um lançamento avulso, ou as ofertas de um domingo fechado (calculadas, não gravadas). */
export interface StatementLine {
  date: string;
  kind: 'OFFERING' | 'INCOME' | 'EXPENSE' | 'REVERSAL';
  description: string;
  /** Com sinal: entrada positiva, saída negativa. */
  signedCents: number;
  /** O lançamento avulso (para estornar); `null` nas ofertas do domingo. */
  entryId: CashEntryId | null;
  /** Já tem estorno (a tela não oferece estornar de novo). */
  reversed: boolean;
  /** Saldo depois desta linha. */
  balanceCents: number;
}

/**
 * O extrato do caixa (ADR 0025, item 5): os lançamentos avulsos mais as ofertas dos domingos FECHADOS, por data (no mesmo
 * dia, a oferta do domingo primeiro), com o saldo corrente. Domingo aberto não entra: a oferta ainda pode mudar.
 */
export function statement(
  entries: readonly CashEntry[],
  lessons: readonly Lesson[],
): StatementLine[] {
  const offerings = lessons
    .filter((l) => l.status === 'CLOSED')
    .map((l) => ({
      date: l.date.value,
      kind: 'OFFERING' as const,
      description: 'Ofertas das classes',
      signedCents: [...l.records.values()].reduce(
        (sum, r) => sum + r.offeringCents,
        0,
      ),
      entryId: null,
      reversed: false,
    }))
    .filter((o) => o.signedCents > 0);
  const reversedIds = new Set(entries.map((e) => e.reversesId));
  const manual = entries.map((e) => ({
    date: e.date.value,
    kind:
      e.reversesId !== null
        ? ('REVERSAL' as const)
        : e.direction === 'IN'
          ? ('INCOME' as const)
          : ('EXPENSE' as const),
    description: e.description,
    signedCents: e.signedCents,
    entryId: e.id,
    reversed: reversedIds.has(e.id),
  }));
  let balance = 0;
  return [...offerings, ...manual]
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        Number(a.kind !== 'OFFERING') - Number(b.kind !== 'OFFERING'),
    )
    .map((line) => {
      balance += line.signedCents;
      return { ...line, balanceCents: balance };
    });
}
