import type {
  CanteenUnit,
  CashEntryKind,
  CurrentUser,
  MovementReason,
  PaymentMethod,
} from '@igreja/contracts';
import { formatMoney, parseMoney } from '../ui/money';

export const UNIT_LABELS: Readonly<Record<CanteenUnit, string>> = {
  un: 'unidade',
  kg: 'kg',
  g: 'g',
  l: 'litro',
  ml: 'ml',
  pct: 'pacote',
  cx: 'caixa',
};

export const REASON_LABELS: Readonly<Record<MovementReason, string>> = {
  PURCHASE: 'Compra',
  CONSUMPTION: 'Consumo',
  LOSS: 'Perda',
};

/**
 * Quem tem SÓ a Cantina (o papel "Cantina", ADR 0027): todas as permissões de todos os papéis são `canteen:*`. Para essa
 * pessoa o menu tem só a Cantina e a tela inicial leva direto a ela.
 */
export function isCanteenOnly(user: CurrentUser): boolean {
  const permissions = user.roles.flatMap((r) => r.permissions);
  return (
    permissions.length > 0 && permissions.every((p) => p.startsWith('canteen:'))
  );
}

// Inteiro e até 3 casas depois da vírgula ("1,5", "0,250", "12").
const QUANTITY = /^(\d{1,6})(?:,(\d{1,3}))?$/;

/** O que a pessoa digitou ("1,5") em MILÉSIMOS (1500), ou `null` se não der para ter certeza. Zero também é `null`. */
export function parseQuantity(text: string): number | null {
  const match = QUANTITY.exec(text.trim());
  if (!match) return null;
  const milli =
    Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0'));
  return milli > 0 ? milli : null;
}

/** 1500 → "1,5"; 2000 → "2"; 250 → "0,25". */
export function formatQuantity(milli: number): string {
  const sign = milli < 0 ? '-' : '';
  const abs = Math.abs(milli);
  const whole = Math.floor(abs / 1000);
  const fraction = String(abs % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');
  return `${sign}${whole}${fraction ? `,${fraction}` : ''}`;
}

/** "1,5 kg", "3 unidades", "1 pacote". */
export function formatAmount(milli: number, unit: CanteenUnit): string {
  const label = UNIT_LABELS[unit];
  const plural =
    Math.abs(milli) !== 1000 &&
    ['unidade', 'litro', 'pacote', 'caixa'].includes(label)
      ? `${label}s`
      : label;
  return `${formatQuantity(milli)} ${plural}`;
}

export const METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  CASH: 'Dinheiro',
  PIX: 'PIX',
  CARD: 'Cartão',
  CREDIT: 'Fiado',
};

/** O carrinho do caixa: produto -> quantidade. Só objetos novos (o React percebe a mudança). */
export type Cart = Readonly<Record<string, number>>;

/** Soma `delta` à quantidade do produto (de 1 a 99); chegando a zero, o produto sai do carrinho. */
export function changeCart(cart: Cart, productId: string, delta: number): Cart {
  const quantity = Math.min(99, (cart[productId] ?? 0) + delta);
  const next = { ...cart };
  if (quantity <= 0) delete next[productId];
  else next[productId] = quantity;
  return next;
}

/** O total do carrinho pelos preços do cardápio (o servidor recalcula; isto é só para a tela). */
export function cartTotal(
  cart: Cart,
  prices: ReadonlyMap<string, number>,
): number {
  return Object.entries(cart).reduce(
    (sum, [id, quantity]) => sum + quantity * (prices.get(id) ?? 0),
    0,
  );
}

/** Troco a devolver; `null` se o recebido não cobre o total. */
export function changeFor(receivedCents: number, totalCents: number) {
  return receivedCents >= totalCents ? receivedCents - totalCents : null;
}

/** Valor em reais onde zero vale (troco inicial, limite do fiado): vazio ou "0" é zero; o resto, como `parseMoney`. */
export function parseMoneyOrZero(text: string): number | null {
  return /^\s*(?:R\$\s*)?0*(?:,0*)?\s*$/.test(text) ? 0 : parseMoney(text);
}

/** Dias de `from` até `to` ("AAAA-MM-DD"), contando no calendário. */
export function daysBetween(from: string, to: string): number {
  const day = (value: string) => Date.parse(`${value}T00:00:00Z`);
  return Math.round((day(to) - day(from)) / 86_400_000);
}

export const ENTRY_LABELS: Readonly<Record<CashEntryKind, string>> = {
  SUPPLY: 'Reforço',
  WITHDRAWAL: 'Sangria',
  EXPENSE: 'Despesa',
};

/** A diferença do fechamento (contado − esperado) em palavras: a cor nunca informa sozinha. */
export function differenceText(cents: number): string {
  if (cents === 0) return 'Confere';
  return cents > 0
    ? `Sobra de ${formatMoney(cents)}`
    : `Falta de ${formatMoney(-cents)}`;
}

/** O período padrão: do dia 1º do mês até hoje ("AAAA-MM-DD"). */
export function monthToDate(today: string): { from: string; to: string } {
  return { from: `${today.slice(0, 8)}01`, to: today };
}
