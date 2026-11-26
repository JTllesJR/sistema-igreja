/**
 * As seis cores de apoio do DESIGN.md (ADR 0032), sempre em par: fundo claro e texto escuro da mesma família, para o
 * contraste passar no WCAG AA. Servem para avatares, ícones de atalho e o quadrado dos produtos sem foto.
 */
export const TINTS = [
  'peach',
  'mint',
  'sky',
  'rose',
  'lemon',
  'lilac',
] as const;
export type Tint = (typeof TINTS)[number];

/** O par de uma pessoa ou produto sai do nome: a mesma pessoa tem sempre a mesma cor, em qualquer tela. */
export function tintFor(seed: string): Tint {
  let hash = 0;
  for (const char of seed.trim().toLowerCase()) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return TINTS[hash % TINTS.length]!;
}

// Escritas por extenso para o Tailwind encontrar as classes no código (ele não monta nomes em tempo de execução).
const CLASSES: Record<Tint, string> = {
  peach: 'bg-peach-tint text-peach-ink',
  mint: 'bg-mint-tint text-mint-ink',
  sky: 'bg-sky-tint text-sky-ink',
  rose: 'bg-rose-tint text-rose-ink',
  lemon: 'bg-lemon-tint text-lemon-ink',
  lilac: 'bg-lilac-tint text-lilac-ink',
};

export function tintClass(tint: Tint): string {
  return CLASSES[tint];
}
