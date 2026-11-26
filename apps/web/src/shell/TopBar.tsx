import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

/**
 * O cabeçalho compacto do celular (ADR 0034): fixo no topo, abaixo da área da câmera/relógio (`safe-area-inset-top`).
 * À esquerda fica o "voltar" da página (o `backLinkClass` se encaixa aqui sozinho, ver `ui/styles.ts`); no meio, o título
 * da página aparece quando o título grande (o `h1`) passa por baixo dele, como nos apps nativos. Some a partir de `lg`.
 */
export function TopBar() {
  const { pathname } = useLocation();
  const [title, setTitle] = useState<string | null>(null);

  useEffect(() => {
    const update = () => {
      const heading = document.querySelector('main h1');
      // 52 px: a altura da barra. O título só entra quando o de baixo já sumiu atrás dela.
      setTitle(
        heading && heading.getBoundingClientRect().bottom < 52
          ? heading.textContent
          : null,
      );
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [pathname]);

  return (
    <header
      className={`sticky top-0 z-30 flex h-[calc(52px+env(safe-area-inset-top))] items-center bg-canvas/90 px-14 pt-[env(safe-area-inset-top)] backdrop-blur-md transition-shadow lg:hidden print:hidden ${title ? 'shadow-[0_1px_0_var(--color-hairline)]' : ''}`}
    >
      {/* aria-hidden: é a repetição visual do h1, que o leitor de tela já anuncia. */}
      <p
        aria-hidden="true"
        className={`w-full truncate text-center text-base font-bold transition-opacity duration-200 ${title ? 'opacity-100' : 'opacity-0'}`}
      >
        {title}
      </p>
    </header>
  );
}
