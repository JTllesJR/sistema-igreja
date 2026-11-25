import { useEffect, useId, useRef, useState } from 'react';
import { primaryButtonClass, secondaryButtonClass } from '../ui/styles';
import type { TutorialStep } from './steps';

/**
 * O tutorial em cartões (ADR 0030), sobre o `<dialog>` NATIVO como o `ConfirmDialog`: `showModal()` prende o foco dentro e
 * `Esc` fecha (conta como "pular"). A cada passo o foco vai para o título, para o leitor de tela ler o cartão novo.
 * `onClose(true)` = chegou ao fim; `onClose(false)` = pulou.
 */
export function TutorialDialog({
  steps,
  onClose,
}: {
  steps: readonly TutorialStep[];
  onClose: (finished: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [index, setIndex] = useState(0);
  // Quem abriu (o botão de "Minha conta") recebe o foco de volta; guardado antes de qualquer efeito, como no ConfirmDialog.
  const opener = useRef(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    const back = opener.current;
    return () => back?.focus();
  }, []);

  useEffect(() => titleRef.current?.focus(), [index]);

  const step = steps[index];
  if (step === undefined) return null;
  const last = index === steps.length - 1;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // `Esc` e o fechar do navegador: é pular.
      onCancel={(event) => {
        event.preventDefault();
        onClose(false);
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-xl border border-hairline bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/45"
    >
      <p className="text-xs font-medium tracking-wide text-muted uppercase">
        Passo {index + 1} de {steps.length}
      </p>
      <h2
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        // Recebe o foco só para o leitor de tela começar pelo título; não é clicável, então sem a moldura de foco.
        className="mt-1 text-lg font-semibold outline-none"
      >
        {step.title}
      </h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-base">
        {step.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {!last && (
          <button
            type="button"
            onClick={() => onClose(false)}
            className="mr-auto inline-flex h-11 items-center rounded-lg px-2 text-sm font-medium text-soft-ink underline underline-offset-2 hover:text-ink"
          >
            Pular tutorial
          </button>
        )}
        <div className="ml-auto flex gap-3">
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex(index - 1)}
              className={secondaryButtonClass}
            >
              Voltar
            </button>
          )}
          <button
            type="button"
            onClick={() => (last ? onClose(true) : setIndex(index + 1))}
            className={primaryButtonClass}
          >
            {last ? 'Concluir' : 'Próximo'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
