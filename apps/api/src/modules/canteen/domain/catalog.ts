import type { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import {
  detectImageType,
  MAX_IMAGE_BYTES,
  type ImageContentType,
} from '../../../shared/domain/image.js';
import { collapseWhitespace } from '../../../shared/domain/text.js';
import type {
  CategoryId,
  ProductId,
  StockMovementId,
  SupplyId,
} from './ids.js';

/** Teto de preço e de custo: R$ 10 mil em centavos (só barra digitação absurda numa cantina). */
export const MAX_PRICE_CENTS = 1_000_000;
/** Quantidades em MILÉSIMOS da unidade (1,5 kg = 1500): inteiro, sem ponto flutuante, como o dinheiro. */
export const MAX_QUANTITY_MILLI = 100_000_000;

export const UNITS = ['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx'] as const;
export type Unit = (typeof UNITS)[number];

export function itemName(raw: string): string {
  const value = collapseWhitespace(raw);
  if (value.length < 2 || value.length > 60) {
    throw new ValidationError('name', 'Informe o nome (de 2 a 60 caracteres).');
  }
  return value;
}

function cents(raw: number, field: string, min: number): number {
  if (!Number.isInteger(raw) || raw < min || raw > MAX_PRICE_CENTS) {
    throw new ValidationError(field, 'Valor inválido.');
  }
  return raw;
}

function quantity(raw: number, field: string, min: number): number {
  if (!Number.isInteger(raw) || raw < min || raw > MAX_QUANTITY_MILLI) {
    throw new ValidationError(field, 'Quantidade inválida.');
  }
  return raw;
}

/** Produto do cardápio (CAN-04). Inativo some do caixa, mas continua nas vendas antigas: não se apaga. */
export class Product {
  #name: string;
  #priceCents: number;
  #active: boolean;
  #categoryId: CategoryId | null;
  #photoId: string | null;

  private constructor(
    readonly id: ProductId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    name: string,
    priceCents: number,
    active: boolean,
    categoryId: CategoryId | null,
    photoId: string | null,
    readonly version: number,
  ) {
    this.#name = name;
    this.#priceCents = priceCents;
    this.#active = active;
    this.#categoryId = categoryId;
    this.#photoId = photoId;
  }

  static create(input: {
    id: ProductId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    priceCents: number;
  }): Product {
    return new Product(
      input.id,
      input.organizationId,
      input.congregationId,
      itemName(input.name),
      cents(input.priceCents, 'priceCents', 1),
      true,
      null,
      null,
      0,
    );
  }

  static restore(input: {
    id: ProductId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    priceCents: number;
    active: boolean;
    categoryId: CategoryId | null;
    photoId: string | null;
    version: number;
  }): Product {
    return new Product(
      input.id,
      input.organizationId,
      input.congregationId,
      input.name,
      input.priceCents,
      input.active,
      input.categoryId,
      input.photoId,
      input.version,
    );
  }

  get name(): string {
    return this.#name;
  }
  get priceCents(): number {
    return this.#priceCents;
  }
  get active(): boolean {
    return this.#active;
  }
  /** A aba do Vender onde ele aparece (ADR 0033); sem categoria, só em "Todos". */
  get categoryId(): CategoryId | null {
    return this.#categoryId;
  }
  /** O arquivo da foto (porta `FileStorage`, ADR 0029); sem foto, a tela mostra as iniciais. */
  get photoId(): string | null {
    return this.#photoId;
  }

  update(input: {
    name: string;
    priceCents: number;
    active: boolean;
    /** Ausente, a categoria fica como está; `null` tira o produto da categoria. */
    categoryId?: CategoryId | null;
  }): void {
    this.#name = itemName(input.name);
    this.#priceCents = cents(input.priceCents, 'priceCents', 1);
    this.#active = input.active;
    if (input.categoryId !== undefined) this.#categoryId = input.categoryId;
  }

  /** Troca (ou tira, com `null`) a foto e devolve a anterior: quem chama apaga o arquivo velho do armazenamento. */
  setPhoto(photoId: string | null): string | null {
    const previous = this.#photoId;
    this.#photoId = photoId;
    return previous;
  }
}

/** Foto do produto já validada: o mesmo critério da foto de perfil (`shared/domain/image.ts`). */
export class ProductPhoto {
  private constructor(
    readonly contentType: ImageContentType,
    readonly bytes: Uint8Array,
  ) {}

  static create(bytes: Uint8Array): ProductPhoto {
    if (bytes.length > MAX_IMAGE_BYTES) {
      throw new ValidationError('photo', 'A foto deve ter no máximo 2 MB.');
    }
    const type = detectImageType(bytes);
    if (!type) {
      throw new ValidationError(
        'photo',
        'Envie uma foto em JPEG, PNG ou WebP.',
      );
    }
    return new ProductPhoto(type, bytes);
  }
}

/**
 * Categoria do cardápio (ADR 0033): só o nome, cadastrado pela Cantina; vira uma aba do Vender, na ordem de `position`.
 * O nome é único na congregação sem caixa nem acento (o repositório confere, como no produto).
 */
export class Category {
  #name: string;
  #position: number;

  private constructor(
    readonly id: CategoryId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    name: string,
    position: number,
    readonly version: number,
  ) {
    this.#name = name;
    this.#position = position;
  }

  static create(input: {
    id: CategoryId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    position: number;
  }): Category {
    return new Category(
      input.id,
      input.organizationId,
      input.congregationId,
      itemName(input.name),
      position(input.position),
      0,
    );
  }

  static restore(input: {
    id: CategoryId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    position: number;
    version: number;
  }): Category {
    return new Category(
      input.id,
      input.organizationId,
      input.congregationId,
      input.name,
      input.position,
      input.version,
    );
  }

  get name(): string {
    return this.#name;
  }
  get position(): number {
    return this.#position;
  }

  rename(name: string): void {
    this.#name = itemName(name);
  }

  moveTo(value: number): void {
    this.#position = position(value);
  }
}

function position(raw: number): number {
  if (!Number.isInteger(raw) || raw < 0 || raw > 10_000) {
    throw new ValidationError('position', 'Posição inválida.');
  }
  return raw;
}

/** Insumo do estoque (CAN-01): unidade, custo de referência e estoque mínimo (abaixo dele, alerta). */
export class Supply {
  #name: string;
  #unit: Unit;
  #costCents: number;
  #minimumMilli: number;
  #active: boolean;

  private constructor(
    readonly id: SupplyId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    name: string,
    unit: Unit,
    costCents: number,
    minimumMilli: number,
    active: boolean,
    readonly version: number,
  ) {
    this.#name = name;
    this.#unit = unit;
    this.#costCents = costCents;
    this.#minimumMilli = minimumMilli;
    this.#active = active;
  }

  static create(input: {
    id: SupplyId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    unit: Unit;
    costCents: number;
    minimumMilli: number;
  }): Supply {
    return new Supply(
      input.id,
      input.organizationId,
      input.congregationId,
      itemName(input.name),
      input.unit,
      cents(input.costCents, 'costCents', 0),
      quantity(input.minimumMilli, 'minimumMilli', 0),
      true,
      0,
    );
  }

  static restore(input: {
    id: SupplyId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    name: string;
    unit: Unit;
    costCents: number;
    minimumMilli: number;
    active: boolean;
    version: number;
  }): Supply {
    return new Supply(
      input.id,
      input.organizationId,
      input.congregationId,
      input.name,
      input.unit,
      input.costCents,
      input.minimumMilli,
      input.active,
      input.version,
    );
  }

  get name(): string {
    return this.#name;
  }
  get unit(): Unit {
    return this.#unit;
  }
  get costCents(): number {
    return this.#costCents;
  }
  get minimumMilli(): number {
    return this.#minimumMilli;
  }
  get active(): boolean {
    return this.#active;
  }

  update(input: {
    name: string;
    unit: Unit;
    costCents: number;
    minimumMilli: number;
    active: boolean;
  }): void {
    this.#name = itemName(input.name);
    this.#unit = input.unit;
    this.#costCents = cents(input.costCents, 'costCents', 0);
    this.#minimumMilli = quantity(input.minimumMilli, 'minimumMilli', 0);
    this.#active = input.active;
  }
}

/** Entrada é compra; saída é consumo ou perda (o documento pede o motivo). */
export type MovementReason = 'PURCHASE' | 'CONSUMPTION' | 'LOSS';

/**
 * Um movimento do estoque de um insumo (CAN-02 e CAN-03). Estoque não é dinheiro: o movimento errado se desfaz (apagado,
 * com registro na trilha), desde que o estoque não fique negativo (ADR 0027, item 2).
 */
export class StockMovement {
  private constructor(
    readonly id: StockMovementId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    readonly supplyId: SupplyId,
    readonly reason: MovementReason,
    readonly quantityMilli: number,
    readonly note: string | null,
    readonly date: CalendarDate,
  ) {}

  static create(input: {
    id: StockMovementId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    supplyId: SupplyId;
    reason: MovementReason;
    quantityMilli: number;
    note: string | null;
    date: CalendarDate;
  }): StockMovement {
    const note =
      input.note === null ? null : collapseWhitespace(input.note) || null;
    if (note !== null && note.length > 200) {
      throw new ValidationError('note', 'Use no máximo 200 caracteres.');
    }
    if (input.reason === 'LOSS' && note === null) {
      throw new ValidationError('note', 'Diga o motivo da perda.');
    }
    return StockMovement.restore({
      ...input,
      quantityMilli: quantity(input.quantityMilli, 'quantityMilli', 1),
      note,
    });
  }

  static restore(input: {
    id: StockMovementId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    supplyId: SupplyId;
    reason: MovementReason;
    quantityMilli: number;
    note: string | null;
    date: CalendarDate;
  }): StockMovement {
    return new StockMovement(
      input.id,
      input.organizationId,
      input.congregationId,
      input.supplyId,
      input.reason,
      input.quantityMilli,
      input.note,
      input.date,
    );
  }

  /** Quanto muda o estoque: compra soma, consumo e perda subtraem. */
  get signedMilli(): number {
    return this.reason === 'PURCHASE'
      ? this.quantityMilli
      : -this.quantityMilli;
  }
}

/** O saldo de cada insumo (só os que têm movimento aparecem no mapa). */
export function stockBalances(
  movements: readonly StockMovement[],
): Map<SupplyId, number> {
  const balances = new Map<SupplyId, number>();
  for (const m of movements) {
    balances.set(m.supplyId, (balances.get(m.supplyId) ?? 0) + m.signedMilli);
  }
  return balances;
}

/** Algum insumo ficaria negativo? (Saída a mais, ou desfazer uma compra já consumida.) */
export const anyNegativeStock = (movements: readonly StockMovement[]) =>
  [...stockBalances(movements).values()].some((balance) => balance < 0);
