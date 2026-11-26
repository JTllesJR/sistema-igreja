import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

/**
 * Folha de baixo (DESIGN.md, ADR 0032): no celular sobe de baixo, presa à borda, ao alcance do polegar; no computador vira
 * uma janela no meio da tela. Usa o `<dialog>` nativo como o `ConfirmDialog` (ADR 0021): `showModal()` prende o foco, `Esc`
 * fecha. Montada = aberta: quem usa só a mostra quando quer. Tocar no fundo escurecido também fecha.
 */
export function BottomSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Mesmo cuidado do ConfirmDialog: devolver o foco a quem abriu, guardado no primeiro render.
  const opener = useRef(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  useEffect(() => () => opener.current?.focus(), []);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // O clique no fundo chega no próprio <dialog> (o ::backdrop é dele); dentro da folha, o alvo é um filho.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-[26px] bg-surface px-4 pt-2 pb-[max(20px,env(safe-area-inset-bottom))] text-ink backdrop:bg-brand/45 motion-safe:animate-up motion-safe:backdrop:animate-fade lg:m-auto lg:w-[min(32rem,calc(100%-2rem))] lg:rounded-[26px] lg:pb-5"
    >
      <div className="grid gap-4">
        <span
          aria-hidden="true"
          className="mx-auto h-1.5 w-10 rounded-full bg-hairline lg:hidden"
        />
        <div className="flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-xl font-extrabold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-11 items-center justify-center rounded-full bg-track"
          >
            <Icon name="close" />
            <span className="sr-only">Fechar</span>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
