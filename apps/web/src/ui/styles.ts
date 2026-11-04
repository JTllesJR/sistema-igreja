/**
 * Classes compartilhadas, com os tokens do DESIGN.md (`index.css`): campos e botões de 44px, foco visível, sem sombra.
 * O foco usa a regra global de `:focus-visible`; aqui só o que muda por componente.
 */

export const fieldClass =
  'mt-1 block h-11 w-full rounded-lg border border-control bg-surface px-3 text-base text-ink aria-[invalid=true]:border-red-600';

const buttonBase =
  'inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-base font-medium disabled:cursor-not-allowed disabled:opacity-60';

export const primaryButtonClass = `${buttonBase} bg-brand text-white hover:bg-brand-soft`;

export const secondaryButtonClass = `${buttonBase} border border-control bg-surface text-ink hover:bg-canvas`;

/** Ação destrutiva (estornar, desativar, anonimizar). Sempre com confirmação e texto que diz o que acontece. */
export const dangerButtonClass = `${buttonBase} bg-red-700 text-white hover:bg-red-800`;

/** O lado "não" de uma decisão (recusar), ao lado de um botão principal: destrutivo, mas sem competir com ele. */
export const dangerOutlineButtonClass = `${buttonBase} border border-alert-line bg-surface text-alert-ink hover:bg-alert-tint`;

/** Botão menor para ações dentro de listas (continua com alvo de toque de 40px). */
export const smallButtonClass =
  'inline-flex h-10 items-center justify-center rounded-lg border border-control bg-surface px-3 text-sm font-medium text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-60';

/** O "voltar" do topo da tela: seta e texto, alvo de 44 px, sem sublinhado; o recuo à esquerda alinha a seta ao título. */
export const backLinkClass =
  '-ml-2 inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-soft-ink hover:bg-hairline/50 hover:text-ink active:bg-hairline';

export const cardClass = 'rounded-xl border border-hairline bg-surface p-5';
