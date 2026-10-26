import {
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  dangerButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './styles';

/**
 * Confirmação de ação séria (estornar, cancelar, arquivar) sobre o `<dialog>` NATIVO (ADR 0021, seção 3): `showModal()`
 * prende o foco dentro, `Esc` fecha e o foco volta para quem abriu, tudo pelo navegador. Aberto enquanto `open` for true;
 * `children` pode trazer campos (o motivo de um estorno), enviados junto com a confirmação.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  tone = 'primary',
  pending = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // O navegador só devolve o foco quando o diálogo FECHA. Quem usa costuma tirá-lo da tela ainda aberto (a ação terminou),
  // e aí o foco cairia no começo da página: guardamos quem abriu e devolvemos o foco a ele. Guardado no PRIMEIRO render,
  // antes de qualquer efeito: no modo estrito do React os efeitos rodam duas vezes, e na segunda o foco já está no diálogo.
  const opener = useRef(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  useEffect(() => () => opener.current?.focus(), []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function submit(event: FormEvent) {
    event.preventDefault();
    onConfirm();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // `Esc` e o fechar do navegador passam por aqui: o estado do React acompanha.
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-xl border border-hairline bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/45"
    >
      <form onSubmit={submit} className="space-y-4">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <div className="space-y-3 text-sm">{children}</div>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className={secondaryButtonClass}
          >
            Voltar
          </button>
          <button
            type="submit"
            disabled={pending}
            className={
              tone === 'danger' ? dangerButtonClass : primaryButtonClass
            }
          >
            {pending ? 'Aguarde…' : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
