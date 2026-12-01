import type { CurrentUser } from '@igreja/contracts';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useCanteenCongregation, useOpenOrdersCount } from '../canteen/queries';
import { BottomSheet } from '../ui/BottomSheet';
import { Icon } from '../ui/Icon';
import { tintClass, tintFor } from '../ui/tint';
import {
  activeItem,
  bottomBarFor,
  keyboardOpen,
  type NavItem,
} from './navigation';

/**
 * A barra de baixo do celular (ADR 0032, item 3): atalhos do papel, o botão redondo do centro com a ação principal
 * ("Vender", "Lançar") e o "Mais", que abre o resto. Some a partir de `lg`, onde fica o menu lateral.
 */
export function BottomBar({
  user,
  headquartersId,
  onMore,
}: {
  user: CurrentUser;
  headquartersId: string | null;
  onMore: () => void;
}) {
  const { pathname } = useLocation();
  const [choosing, setChoosing] = useState(false);
  const typing = useKeyboardOpen();
  const { shortcuts, center } = bottomBarFor(user, headquartersId);
  const targets = [
    ...shortcuts,
    ...(center?.kind === 'link' ? [{ ...center, description: '' }] : []),
  ];
  const active = activeItem(targets, pathname);
  // Com o botão do centro: dois atalhos à esquerda dele e o resto à direita.
  const left = center ? shortcuts.slice(0, 2) : shortcuts;
  const right = center ? shortcuts.slice(2) : [];
  const centerActive = center?.kind === 'link' && active === center.to;

  return (
    <nav
      aria-label="Atalhos"
      // Com o teclado aberto a barra sai do caminho (ver keyboardOpen).
      className={`fixed inset-x-0 bottom-0 z-20 ${typing ? 'hidden' : 'grid'} auto-cols-fr grid-flow-col items-end bg-surface pb-[max(6px,env(safe-area-inset-bottom))] shadow-[0_-1px_0_var(--color-hairline)] lg:hidden print:hidden`}
    >
      {left.map((item) => (
        <Shortcut key={item.to} item={item} current={item.to === active} />
      ))}
      {center && (
        <div className="relative flex h-16 justify-center">
          {center.kind === 'link' ? (
            <Link
              to={center.to}
              viewTransition
              aria-current={centerActive ? 'page' : undefined}
              className={`${fab} ${centerActive ? 'bg-brand text-gold' : 'bg-gold text-brand'}`}
            >
              <Icon name={center.icon} />
              {center.label}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setChoosing(true)}
              className={`${fab} bg-gold text-brand`}
            >
              <Icon name={center.icon} />
              {center.label}
            </button>
          )}
        </div>
      )}
      {right.map((item) => (
        <Shortcut key={item.to} item={item} current={item.to === active} />
      ))}
      <button type="button" onClick={onMore} className={itemClass}>
        <span className={pillClass}>
          <Icon name="menu" />
        </span>
        Mais
      </button>
      {choosing && center?.kind === 'sheet' && (
        <BottomSheet title={center.label} onClose={() => setChoosing(false)}>
          <ul className="grid grid-cols-2 gap-2">
            {center.options.map((option) => (
              <li key={option.to}>
                <Link
                  to={option.to}
                  viewTransition
                  onClick={() => setChoosing(false)}
                  className="grid min-h-24 justify-items-center gap-2 rounded-[18px] bg-track p-3 text-center font-bold"
                >
                  <span
                    className={`grid size-12 place-items-center rounded-2xl ${tintClass(tintFor(option.label))}`}
                  >
                    <Icon name={option.icon} />
                  </span>
                  {option.label}
                </Link>
              </li>
            ))}
          </ul>
        </BottomSheet>
      )}
    </nav>
  );
}

/** Acompanha o foco e o tamanho da área visível: o teclado do celular abre e fecha sem avisar de outro jeito. */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () =>
      setOpen(
        keyboardOpen(
          document.activeElement as HTMLInputElement | null,
          viewport?.height ?? window.innerHeight,
          window.innerHeight,
        ),
      );
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    viewport?.addEventListener('resize', update);
    return () => {
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
      viewport?.removeEventListener('resize', update);
    };
  }, []);
  return open;
}

// O botão do centro sobe 26 px acima da barra, com um anel branco que o separa do conteúdo.
const fab =
  'absolute -top-6.5 grid size-17 place-items-center content-center rounded-full text-[11px] font-extrabold shadow-[0_0_0_5px_var(--color-surface),0_8px_18px_-6px_rgb(138_101_22/0.7)] transition-transform active:scale-[0.92] [&_svg]:size-6.5';
const itemClass =
  'group grid min-h-16 content-center justify-items-center gap-0.5 text-[11px] font-semibold text-soft-ink aria-[current=page]:font-extrabold aria-[current=page]:text-brand';
// A pílula dourada clara se abre atrás do ícone do atalho ativo.
const pillClass =
  'relative grid h-8 w-14 place-items-center before:absolute before:inset-0 before:rounded-full before:bg-gold-tint before:opacity-0 before:transition before:duration-250 before:scale-x-30 group-aria-[current=page]:before:scale-x-100 group-aria-[current=page]:before:opacity-100 [&_svg]:relative [&_svg]:size-6';

function Shortcut({ item, current }: { item: NavItem; current: boolean }) {
  return (
    <Link
      to={item.to}
      viewTransition
      aria-current={current ? 'page' : undefined}
      className={itemClass}
    >
      <span className={pillClass}>
        <Icon name={item.icon} />
        {item.to === '/cantina/pedidos' && <OpenOrdersBadge />}
      </span>
      {item.label}
    </Link>
  );
}

/** A bolinha dos Pedidos (ADR 0033): quantos estão abertos, como o "Em aberto (48)•" do Nex. Só o número, sem nomes. */
function OpenOrdersBadge() {
  const choice = useCanteenCongregation();
  const count =
    useOpenOrdersCount(choice.selected?.id ?? null).data?.count ?? 0;
  if (count === 0) return null;
  return (
    <span className="absolute -top-1 right-2 grid h-5 min-w-5 place-items-center rounded-full bg-[#e11d48] px-1 text-[11px] leading-none font-extrabold text-white ring-2 ring-surface">
      {count}
      <span className="sr-only"> {count === 1 ? 'aberto' : 'abertos'}</span>
    </span>
  );
}
