/**
 * Classes compartilhadas, com os tokens do DESIGN.md (`index.css`, ADR 0032): campos e botões de 48px no celular e 44px no
 * computador, cantos de 14px, texto forte. O foco usa a regra global de `:focus-visible`; aqui só o que muda por componente.
 */

export const fieldClass =
  'mt-1 block h-12 w-full rounded-[14px] border border-control bg-surface px-3 text-base text-ink aria-[invalid=true]:border-red-600 lg:h-11';

const buttonBase =
  'inline-flex h-12 items-center justify-center gap-2 rounded-[14px] px-4 text-base font-bold transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 lg:h-11';

export const primaryButtonClass = `${buttonBase} bg-brand text-white hover:bg-brand-soft`;

/** A ação de venda (Cobrar, Concluir venda): dourado com texto marinho (~8:1). Nunca texto branco sobre o dourado. */
export const saleButtonClass = `${buttonBase} bg-gold text-brand hover:brightness-95`;

export const secondaryButtonClass = `${buttonBase} bg-track text-ink hover:bg-hairline`;

/** Ação destrutiva (estornar, desativar, anonimizar). Sempre com confirmação e texto que diz o que acontece. */
export const dangerButtonClass = `${buttonBase} bg-red-700 text-white hover:bg-red-800`;

/** O lado "não" de uma decisão (recusar), ao lado de um botão principal: destrutivo, mas sem competir com ele. */
export const dangerOutlineButtonClass = `${buttonBase} border border-alert-line bg-surface text-alert-ink hover:bg-alert-tint`;

/** Botão menor para ações dentro de listas (continua com alvo de toque de 40px). */
export const smallButtonClass =
  'inline-flex h-10 items-center justify-center rounded-xl bg-track px-3 text-sm font-semibold text-ink hover:bg-hairline disabled:cursor-not-allowed disabled:opacity-45';

/** O "voltar" do topo da tela: seta e texto, alvo de 44 px, sem sublinhado; o recuo à esquerda alinha a seta ao título. */
export const backLinkClass =
  '-ml-2 inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-soft-ink hover:bg-hairline/50 hover:text-ink active:bg-hairline';

export const cardClass = 'rounded-[18px] bg-surface p-5';
