import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import {
  collapseWhitespace,
  comparisonKey,
} from '../../../shared/domain/text.js';
import type { ClassId, MagazineMovementId } from './ids.js';

/** "2026-T4": o trimestre das revistas (as da EBD são trimestrais). */
const QUARTER = /^\d{4}-T[1-4]$/;

export type MagazineKind = 'RECEIVED' | 'DISTRIBUTED';

export function quarterOf(raw: string): string {
  if (!QUARTER.test(raw)) {
    throw new ValidationError('quarter', 'Use o trimestre como 2026-T4.');
  }
  return raw;
}

/**
 * Um movimento de revistas (ADR 0025, item 6): chegaram N de um título no trimestre, ou foram entregues N a uma classe.
 * Revista é distribuída, não vendida: nada passa pelo caixa.
 */
export class MagazineMovement {
  private constructor(
    readonly id: MagazineMovementId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly quarter: string,
    readonly title: string,
    readonly kind: MagazineKind,
    /** Só na entrega. */
    readonly classId: ClassId | null,
    readonly quantity: number,
    readonly date: CalendarDate,
  ) {}

  static create(input: {
    id: MagazineMovementId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    quarter: string;
    title: string;
    kind: MagazineKind;
    classId: ClassId | null;
    quantity: number;
    date: CalendarDate;
  }): MagazineMovement {
    const title = collapseWhitespace(input.title);
    if (title.length < 2 || title.length > 80) {
      throw new ValidationError(
        'title',
        'Informe o título da revista (de 2 a 80 caracteres).',
      );
    }
    if (
      !Number.isInteger(input.quantity) ||
      input.quantity < 1 ||
      input.quantity > 10_000
    ) {
      throw new ValidationError('quantity', 'Informe a quantidade.');
    }
    if ((input.kind === 'DISTRIBUTED') !== (input.classId !== null)) {
      throw new ValidationError(
        'classId',
        input.kind === 'DISTRIBUTED'
          ? 'Escolha a classe que recebeu as revistas.'
          : 'A chegada de revistas não tem classe.',
      );
    }
    return MagazineMovement.restore({
      ...input,
      quarter: quarterOf(input.quarter),
      title,
    });
  }

  static restore(input: {
    id: MagazineMovementId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    quarter: string;
    title: string;
    kind: MagazineKind;
    classId: ClassId | null;
    quantity: number;
    date: CalendarDate;
  }): MagazineMovement {
    return new MagazineMovement(
      input.id,
      input.organizationId,
      input.congregationId,
      input.quarter,
      input.title,
      input.kind,
      input.classId,
      input.quantity,
      input.date,
    );
  }
}

export interface MagazineStock {
  title: string;
  received: number;
  distributed: number;
  balance: number;
}

/** O estoque do trimestre por título (títulos iguais sem caixa nem acento são o mesmo), em ordem de título. */
export function magazineStock(
  movements: readonly MagazineMovement[],
): MagazineStock[] {
  const byTitle = new Map<string, MagazineStock>();
  for (const m of movements) {
    const key = comparisonKey(m.title);
    const row = byTitle.get(key) ?? {
      title: m.title,
      received: 0,
      distributed: 0,
      balance: 0,
    };
    if (m.kind === 'RECEIVED') row.received += m.quantity;
    else row.distributed += m.quantity;
    row.balance = row.received - row.distributed;
    byTitle.set(key, row);
  }
  return [...byTitle.values()].sort((a, b) =>
    a.title.localeCompare(b.title, 'pt-BR'),
  );
}

/** O estoque ficaria negativo em algum título? (Entrega a mais, ou desfazer uma chegada já entregue.) */
export const anyNegative = (movements: readonly MagazineMovement[]) =>
  magazineStock(movements).some((s) => s.balance < 0);
