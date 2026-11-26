import { useState, useSyncExternalStore, type ReactNode } from 'react';
import type { IconName } from '../shell/navigation';
import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';
import {
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from './styles';

/*
 * Filtros e ações em folha no celular (ADR 0034). No computador nada muda: os filhos ficam onde a página os pôs. No
 * celular eles vão para uma folha de baixo, aberta por um botão. Os filhos são os MESMOS nos dois casos (só um é
 * montado), então o estado continua na página e os ids não se repetem.
 */

// O `lg` do Tailwind (64rem): o ponto em que a casca troca a barra de baixo pelo menu lateral.
const DESKTOP = '(min-width: 64rem)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Tela de computador (`lg` ou mais)? Acompanha o girar do aparelho e o redimensionar da janela. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP).matches,
  );
}

/**
 * Os filtros de uma lista. No celular, um botão "Filtros" (com quantos estão ligados) abre os campos numa folha; a lista
 * aparece logo na primeira tela, em vez de ficar embaixo de cinco campos. Um formulário dentro dela fecha a folha ao enviar.
 */
export function FilterSheet({
  active,
  ownSubmit = false,
  compact = false,
  children,
}: {
  /** Quantos filtros estão diferentes do padrão. */
  active: number;
  /** Os filtros são um formulário com o próprio "Filtrar": a folha não põe o "Ver resultados". */
  ownSubmit?: boolean;
  /** Botão pequeno, para dividir a linha com outros controles (Agenda), em vez de ocupar a largura toda. */
  compact?: boolean;
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  if (desktop) return children;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={
          compact ? smallButtonClass : `${secondaryButtonClass} w-full`
        }
      >
        <Icon name="filter" />
        {active > 0 ? `Filtros · ${active}` : 'Filtros'}
      </button>
      {open && (
        <BottomSheet title="Filtros" onClose={() => setOpen(false)}>
          {/* O cartão da página vira o miolo da folha: sem o recuo dele, que a folha já tem. */}
          <div onSubmit={() => setOpen(false)} className="grid gap-4 [&>*]:p-0">
            {children}
          </div>
          {!ownSubmit && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className={`${primaryButtonClass} w-full`}
            >
              Ver resultados
            </button>
          )}
        </BottomSheet>
      )}
    </>
  );
}

/**
 * As ações de um item da lista (renomear, arquivar, desativar...). No celular, um botão "⋯ Ações" abre as ações empilhadas numa
 * folha, com a largura toda: um cartão com cinco botões soltos vira um cartão limpo. Tocar numa ação fecha a folha; se a
 * ação abrir uma confirmação ou um formulário, ele aparece por cima ou no próprio cartão, como no computador.
 */
export function ActionSheet({
  title,
  className = 'flex flex-wrap gap-2',
  children,
}: {
  /** O item: vira o título da folha e o nome do botão ("Ações de Caixa Sede"). */
  title: string;
  /** O arranjo dos botões no computador (o que a página já usava). */
  className?: string;
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  if (desktop) return <div className={className}>{children}</div>;
  return (
    <div className={className}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Ações de ${title}`}
        onClick={() => setOpen(true)}
        className={smallButtonClass}
      >
        <Icon name="more" />
        Ações
      </button>
      {open && (
        <BottomSheet title={title} onClose={() => setOpen(false)}>
          {/* Botões da largura toda e altos (48 px), um embaixo do outro, ao alcance do polegar. */}
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- só escuta o clique que sobe dos botões de dentro (Enter e Espaço neles também geram clique). */}
          <div
            onClick={() => setOpen(false)}
            className="grid gap-2 [&_button]:h-12 [&_button]:w-full [&_button]:text-base [&>a]:h-12 [&>a]:w-full [&>a]:text-base"
          >
            {children}
          </div>
        </BottomSheet>
      )}
    </div>
  );
}

/**
 * Um grupo de botões do topo da tela (Nova entrada, Pedir saída, Pedir repasse...). No celular vira UM botão que abre as
 * opções em lista, uma por linha, com a seta à direita: a tela fica limpa e cada opção ganha uma linha de 56 px. No
 * computador, os botões continuam lado a lado, como a página os escreveu.
 */
export function ActionMenu({
  label,
  icon = 'plus',
  className = 'flex flex-wrap gap-2',
  children,
}: {
  /** O nome do botão e o título da lista ("Novo lançamento"). */
  label: string;
  icon?: IconName | 'more';
  /** O arranjo dos botões no computador. */
  className?: string;
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  if (desktop) return <div className={className}>{children}</div>;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`${primaryButtonClass} h-11 shrink-0 rounded-full px-4 text-sm`}
      >
        <Icon name={icon} />
        {label}
      </button>
      {open && (
        <BottomSheet title={label} onClose={() => setOpen(false)}>
          {/*
           * Os filhos são os botões do computador (com as cores deles); aqui o `!` troca a aparência para linhas de lista,
           * com a seta "›" desenhada no ::after. Um só conjunto de filhos, para os dois tamanhos de tela.
           */}
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- só escuta o clique que sobe das opções de dentro (Enter e Espaço nelas também geram clique). */}
          <div
            onClick={() => setOpen(false)}
            className="-mx-1 grid divide-y divide-hairline [&>*]:h-14! [&>*]:w-full! [&>*]:justify-between! [&>*]:rounded-none! [&>*]:bg-transparent! [&>*]:px-1! [&>*]:text-base! [&>*]:font-semibold! [&>*]:text-ink! [&>*]:after:text-2xl [&>*]:after:font-normal [&>*]:after:text-muted [&>*]:after:content-['›'] [&>*]:active:bg-track!"
          >
            {children}
          </div>
        </BottomSheet>
      )}
    </>
  );
}
