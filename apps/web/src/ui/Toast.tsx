import { useEffect } from 'react';

/**
 * O aviso de que deu certo (venda registrada, pagamento recebido): desce do topo com um check que se desenha e some
 * sozinho. A ação já terminou quando ele aparece; ele só acompanha (ADR 0032, item 4). `role="status"` para o leitor de
 * tela anunciar sem roubar o foco. Trocar a `key` de quem usa reinicia a animação e o tempo.
 */
export function Toast({
  title,
  detail,
  onDone,
}: {
  title: string;
  detail?: string;
  onDone: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDone, 2600);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div
      role="status"
      className="fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-40 mx-auto flex max-w-md items-center gap-3 rounded-[18px] bg-brand px-4 py-3 text-white shadow-[0_14px_30px_-12px_rgb(14_26_51/0.7)] motion-safe:animate-drop"
    >
      <span className="flex size-9 flex-none items-center justify-center rounded-full bg-gold text-brand">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-5 fill-none stroke-current"
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Com movimento reduzido, o check já aparece inteiro (sem o tracejado que esconde o traço). */}
          <path
            d="M5 12.5l4.5 4.5L19 7.5"
            className="motion-safe:animate-[draw_350ms_150ms_var(--ease-out-soft)_forwards] motion-safe:[stroke-dasharray:24] motion-safe:[stroke-dashoffset:24]"
          />
        </svg>
      </span>
      <span>
        <strong className="block font-extrabold">{title}</strong>
        {detail && (
          <span className="text-sm text-on-brand-muted">{detail}</span>
        )}
      </span>
    </div>
  );
}
