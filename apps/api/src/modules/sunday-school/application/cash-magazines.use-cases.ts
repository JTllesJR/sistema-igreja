import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import {
  type CashDirection,
  CashEntry,
  type StatementLine,
  statement,
} from '../domain/cash.js';
import {
  CashEntryNotFoundError,
  InsufficientCashError,
  InsufficientMagazinesError,
  MagazineMovementNotFoundError,
  SundaySchoolAccessDeniedError,
} from '../domain/errors.js';
import { CashEntryId, MagazineMovementId } from '../domain/ids.js';
import {
  type MagazineKind,
  MagazineMovement,
  type MagazineStock,
  anyNegative,
  magazineStock,
  quarterOf,
} from '../domain/magazine.js';
import type {
  CashRepository,
  ClassRepository,
  LessonRepository,
  MagazineRepository,
} from '../domain/sunday-school.repositories.js';
import { activeClassOf, writableCongregation } from './common.js';
import type { CongregationDirectory, SundaySchoolAccess } from './ports.js';

const date = (raw: string, field = 'date') => CalendarDate.parse(raw, field);

function writableHere(access: SundaySchoolAccess, raw: string) {
  const congregationId = CongregationId.of(raw);
  if (!access.canWrite(congregationId)) {
    throw new SundaySchoolAccessDeniedError();
  }
  return congregationId;
}

// --- Caixa (ADR 0025, item 5) ------------------------------------------------------------------------------------------

export interface CashView {
  congregationId: string;
  balanceCents: number;
  lines: StatementLine[];
  /** Pode lançar e estornar (o Tesoureiro, só com `cash-read`, não pode). */
  canWrite: boolean;
}

async function currentStatement(
  cash: CashRepository,
  lessons: LessonRepository,
  context: RequestContext,
  congregationId: CongregationId,
) {
  const [entries, closed] = await Promise.all([
    cash.list(context.organizationId, congregationId),
    lessons.listClosed(context.organizationId, congregationId),
  ]);
  return { entries, lines: statement(entries, closed) };
}

const balanceOf = (lines: readonly StatementLine[]) =>
  lines.at(-1)?.balanceCents ?? 0;

/** O extrato do caixa da EBD: lançamentos avulsos + ofertas dos domingos fechados, com o saldo. */
export class GetCashUseCase {
  constructor(
    private readonly cash: CashRepository,
    private readonly lessons: LessonRepository,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId: string },
  ): Promise<CashView> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canReadCash(congregationId)) {
      throw new SundaySchoolAccessDeniedError();
    }
    const { lines } = await currentStatement(
      this.cash,
      this.lessons,
      context,
      congregationId,
    );
    return {
      congregationId,
      balanceCents: balanceOf(lines),
      lines,
      canWrite: access.canWrite(congregationId),
    };
  }
}

export interface RecordCashCommand {
  congregationId: string;
  direction: CashDirection;
  amountCents: number;
  date: string;
  description: string;
}

/** Oferta avulsa ou despesa. Despesa maior que o saldo é recusada (como no financeiro). */
export class RecordCashEntryUseCase {
  constructor(
    private readonly cash: CashRepository,
    private readonly lessons: LessonRepository,
    private readonly directory: CongregationDirectory,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    command: RecordCashCommand,
  ): Promise<{ id: string }> {
    const congregationId = await writableCongregation(
      this.directory,
      context,
      access,
      command.congregationId,
    );
    const entry = CashEntry.record({
      id: CashEntryId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      date: date(command.date),
      direction: command.direction,
      amountCents: command.amountCents,
      description: command.description,
      createdBy: context.actorId,
    });
    if (entry.direction === 'OUT') {
      // shortcut: o saldo é conferido aqui, não numa trava no banco (duas saídas ao mesmo tempo passariam); travar a linha
      // da congregação, como o finance, se a EBD tiver mais de uma pessoa lançando ao mesmo tempo.
      const { lines } = await currentStatement(
        this.cash,
        this.lessons,
        context,
        congregationId,
      );
      if (balanceOf(lines) < entry.amountCents) {
        throw new InsufficientCashError();
      }
    }
    await this.cash.add(entry);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.cash_recorded',
      entity: 'sunday_school_cash_entry',
      entityId: entry.id,
      metadata: { direction: entry.direction, amountCents: entry.amountCents },
    });
    return { id: entry.id };
  }
}

/** Estorna um lançamento avulso (um lançamento novo, contrário). Estornar uma entrada não pode deixar o caixa negativo. */
export class ReverseCashEntryUseCase {
  constructor(
    private readonly cash: CashRepository,
    private readonly lessons: LessonRepository,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    id: string,
    command: { date: string; reason: string },
  ): Promise<{ id: string }> {
    const original = await this.cash.findById(
      context.organizationId,
      CashEntryId.of(id),
    );
    if (!original || !access.canReadCash(original.congregationId)) {
      throw new CashEntryNotFoundError();
    }
    if (!access.canWrite(original.congregationId)) {
      throw new SundaySchoolAccessDeniedError();
    }
    const { entries, lines } = await currentStatement(
      this.cash,
      this.lessons,
      context,
      original.congregationId,
    );
    const reversal = original.reverse({
      id: CashEntryId.of(this.ids.next()),
      date: date(command.date),
      reason: command.reason,
      by: context.actorId,
      alreadyReversed: entries.some((e) => e.reversesId === original.id),
    });
    if (
      reversal.direction === 'OUT' &&
      balanceOf(lines) < reversal.amountCents
    ) {
      throw new InsufficientCashError();
    }
    await this.cash.add(reversal);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.cash_reversed',
      entity: 'sunday_school_cash_entry',
      entityId: reversal.id,
      metadata: { reverses: original.id },
    });
    return { id: reversal.id };
  }
}

// --- Revistas (ADR 0025, item 6) ---------------------------------------------------------------------------------------

export interface MagazinesView {
  quarter: string;
  stock: MagazineStock[];
  movements: {
    id: string;
    title: string;
    kind: MagazineKind;
    classId: string | null;
    quantity: number;
    date: string;
  }[];
  canWrite: boolean;
}

export class GetMagazinesUseCase {
  constructor(private readonly magazines: MagazineRepository) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    query: { congregationId: string; quarter: string },
  ): Promise<MagazinesView> {
    const congregationId = CongregationId.of(query.congregationId);
    if (!access.canRead(congregationId)) {
      throw new SundaySchoolAccessDeniedError();
    }
    const quarter = quarterOf(query.quarter);
    const movements = await this.magazines.list(
      context.organizationId,
      congregationId,
      quarter,
    );
    return {
      quarter,
      stock: magazineStock(movements),
      movements: movements.map((m) => ({
        id: m.id,
        title: m.title,
        kind: m.kind,
        classId: m.classId,
        quantity: m.quantity,
        date: m.date.value,
      })),
      canWrite: access.canWrite(congregationId),
    };
  }
}

export interface RecordMagazineCommand {
  congregationId: string;
  quarter: string;
  title: string;
  kind: MagazineKind;
  classId: string | null;
  quantity: number;
  date: string;
}

/** Chegada ou entrega de revistas. Entregar mais do que há no trimestre é recusado. */
export class RecordMagazineUseCase {
  constructor(
    private readonly magazines: MagazineRepository,
    private readonly classes: ClassRepository,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    command: RecordMagazineCommand,
  ): Promise<{ id: string }> {
    const congregationId = writableHere(access, command.congregationId);
    const classId =
      command.classId === null
        ? null
        : (
            await activeClassOf(
              this.classes,
              context,
              congregationId,
              command.classId,
            )
          ).id;
    const movement = MagazineMovement.create({
      id: MagazineMovementId.of(this.ids.next()),
      organizationId: context.organizationId,
      congregationId,
      quarter: command.quarter,
      title: command.title,
      kind: command.kind,
      classId,
      quantity: command.quantity,
      date: date(command.date),
    });
    const current = await this.magazines.list(
      context.organizationId,
      congregationId,
      movement.quarter,
    );
    if (anyNegative([...current, movement])) {
      throw new InsufficientMagazinesError();
    }
    await this.magazines.add(movement);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.magazines_recorded',
      entity: 'sunday_school_magazine_movement',
      entityId: movement.id,
      metadata: { kind: movement.kind, quantity: movement.quantity },
    });
    return { id: movement.id };
  }
}

/** Desfaz um movimento lançado errado, se o estoque não ficar negativo (revista não é dinheiro: pode sair, com registro). */
export class RemoveMagazineUseCase {
  constructor(
    private readonly magazines: MagazineRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    access: SundaySchoolAccess,
    id: string,
  ): Promise<void> {
    const movement = await this.magazines.findById(
      context.organizationId,
      MagazineMovementId.of(id),
    );
    if (!movement || !access.canRead(movement.congregationId)) {
      throw new MagazineMovementNotFoundError();
    }
    writableHere(access, movement.congregationId);
    const rest = (
      await this.magazines.list(
        context.organizationId,
        movement.congregationId,
        movement.quarter,
      )
    ).filter((m) => m.id !== movement.id);
    if (anyNegative(rest)) throw new InsufficientMagazinesError();
    await this.magazines.remove(context.organizationId, movement.id);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'sunday_school.magazines_removed',
      entity: 'sunday_school_magazine_movement',
      entityId: movement.id,
      metadata: { kind: movement.kind, quantity: movement.quantity },
    });
  }
}
