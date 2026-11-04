import type {
  CanteenUnit,
  CurrentUser,
  MovementReason,
} from '@igreja/contracts';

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
