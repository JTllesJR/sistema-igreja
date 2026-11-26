import type { ReactNode } from 'react';

const TONES = {
  info: 'border-info-line bg-info-tint text-info-ink',
  warn: 'border-wait-line bg-wait-tint text-wait-ink',
  danger: 'border-alert-line bg-alert-tint text-alert-ink',
} as const;

/**
 * Faixa de aviso. A cor reforça, mas quem informa é o texto (DESIGN.md, "Never-Color-Alone"). `danger` é anunciado na
 * hora a leitores de tela (`role="alert"`): use para o que deu errado e o que fazer. `info` e `warn` não interrompem.
 */
export function Notice({
  tone = 'info',
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : undefined}
      className={`rounded-[14px] border px-3.5 py-2.5 text-sm font-medium ${TONES[tone]}`}
    >
      {children}
    </div>
  );
}

/** Selo de situação (DESIGN.md, ADR 0032): etiqueta em maiúsculas que diz o estado em palavras (nunca só a cor). */
const BADGES = {
  neutral: 'bg-track text-soft-ink',
  peach: 'bg-peach-tint text-peach-ink',
  done: 'bg-done-tint text-done-ink',
  wait: 'bg-wait-tint text-wait-ink',
  alert: 'bg-alert-tint text-alert-ink',
  info: 'bg-info-tint text-info-ink',
} as const;

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof BADGES;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-extrabold tracking-wide uppercase ${BADGES[tone]}`}
    >
      {children}
    </span>
  );
}
