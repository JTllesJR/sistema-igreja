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

// Busca sem caixa e sem acento: "pao" acha "Pão de queijo".
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/**
 * A busca em pílula do Vender (ADR 0032): parte do nome, sem caixa nem acento; vazia, devolve todos. Com a aba de categoria
 * (ADR 0033), só os produtos dela; `null` (ou ausente) é a aba "Todos".
 */
export function filterProducts<
  T extends { name: string; categoryId?: string | null },
>(
  products: readonly T[],
  query: string,
  categoryId: string | null = null,
): T[] {
  const wanted = fold(query);
  return products.filter(
    (p) =>
      (categoryId === null || p.categoryId === categoryId) &&
      fold(p.name).includes(wanted),
  );
}

/**
 * O que vai no quadrado do produto sem foto (ADR 0032, item 6): as iniciais das duas primeiras palavras de verdade
 * ("Pastel de carne" → "PC"; "de" não conta) ou, com uma palavra só, as duas primeiras letras ("Coxinha" → "CO").
 */
export function productInitials(name: string): string {
  const words = name.split(/[\s-]+/).filter((w) => w.length > 2);
  const [first, second] = words;
  if (first && second) return `${first[0]}${second[0]}`.toUpperCase();
  return (first ?? name.trim()).slice(0, 2).toUpperCase();
}

/** Mais de 30 dias devendo bloqueia o fiado novo (regra da igreja, ADR 0027, item 4). */
export const OVERDUE_DAYS = 30;

/** O selo de quem deve: a cor reforça, o texto diz (DESIGN.md, Never-Color-Alone). */
export function debtBadge(
  debtCents: number,
  days: number,
): { tone: 'peach' | 'alert'; text: string } {
  return days > OVERDUE_DAYS
    ? { tone: 'alert', text: 'Mais de 30 dias · fiado bloqueado' }
    : { tone: 'peach', text: `Deve ${formatMoney(debtCents)}` };
}

/** "27999991234" → "(27) 99999-1234"; "2733334444" → "(27) 3333-4444". */
export function formatPhone(digits: string): string {
  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  const cut = rest.length === 9 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, cut)}-${rest.slice(cut)}`;
}

// O dia de um instante no horário de Brasília (o caixa da Cantina conta o dia assim, ADR 0027).
const brasiliaDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
});

/** Há quantos dias o pedido está aberto e de que dia ele é (dd/mm), para a faixa e o selo dos pedidos antigos (ADR 0033). */
export function openSince(
  createdAtIso: string,
  today: string,
): { days: number; date: string } {
  const created = brasiliaDay.format(new Date(createdAtIso));
  const days = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${created}T00:00:00Z`)) /
      86_400_000,
  );
  const [, month, day] = created.split('-');
  return { days, date: `${day}/${month}` };
}

/** A largura de cada barra (0 a 100) em relação à maior. Tudo zero: barras vazias, sem dividir por zero. */
export function barShares(values: readonly number[]): number[] {
  const max = Math.max(0, ...values);
  return values.map((v) => (max === 0 ? 0 : Math.round((v / max) * 100)));
}

/** O dia mais forte do período (maior total); no empate fica o primeiro. */
export function strongestDay<T extends { totalCents: number }>(
  days: readonly T[],
): T | null {
  return days.reduce<T | null>(
    (best, d) => (best === null || d.totalCents > best.totalCents ? d : best),
    null,
  );
}

/** Como está o caixa de hoje, para o cartão da tela inicial. */
export function todayStatus(
  session: { closing: unknown } | undefined,
): 'not-open' | 'open' | 'closed' {
  if (!session) return 'not-open';
  return session.closing === null ? 'open' : 'closed';
}
