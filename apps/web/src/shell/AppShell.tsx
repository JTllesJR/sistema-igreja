import type { CurrentUser } from '@igreja/contracts';
import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { ChurchMark } from '../ui/ChurchMark';
import { Icon } from '../ui/Icon';
import { FirstAccessTutorial } from '../tutorial/Tutorial';
import { BottomSheet } from '../ui/BottomSheet';
import { tintClass, tintFor } from '../ui/tint';
import { Avatar } from '../users/Avatar';
import { displayName } from '../users/logic';
import { BottomBar } from './BottomBar';
import { TopBar } from './TopBar';
import { activeItem, describeRoles, navigationFor } from './navigation';

/**
 * Casca de quem está logado (ADR 0021, seção 10; identidade no ADR 0023; celular no ADR 0032). No computador, o menu
 * lateral marinho tem a altura da tela: o menu rola por dentro e "Minha conta" e "Sair" ficam sempre à vista no rodapé. No
 * celular, a barra de baixo com os atalhos do papel e o "Mais", que abre o menu inteiro numa folha. Com senha temporária
 * ainda não trocada o menu some: até trocar, a API só atende a troca de senha.
 */
export function AppShell() {
  const session = useSession();
  if (session.status !== 'authenticated') return <Outlet />;
  return <Shell user={session.user} />;
}

// Dentro do marinho, o contorno de foco do teclado é dourado: o escuro padrão sumiria no fundo.
const onBrand = '[&_:focus-visible]:outline-gold';

function Shell({ user }: { user: CurrentUser }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const names = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const headquartersId =
    congregations.data?.find((c) => c.isHeadquarters)?.id ?? null;
  const pending = user.mustChangePassword;

  // Escolher um destino fecha a folha "Mais" (no computador ela nem abre e fechar não muda nada).
  const close = () => setMoreOpen(false);
  const who = (
    <Who user={user} roles={describeRoles(user, names)} onNavigate={close} />
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr] print:block">
      {/* Computador: menu fixo à esquerda, da altura da tela. */}
      <aside
        className={`sticky top-0 hidden h-dvh flex-col bg-brand text-on-brand lg:flex print:hidden ${onBrand}`}
      >
        <Link to="/" className="block border-b border-brand-line px-5 py-5">
          <ChurchMark tone="dark" />
        </Link>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          {!pending && (
            <Navigation
              user={user}
              headquartersId={headquartersId}
              onNavigate={close}
            />
          )}
        </div>
        <div className="border-t border-brand-line px-4 py-4">{who}</div>
      </aside>

      {/* Celular: a barra de baixo e o "Mais", com o menu inteiro e a conta numa folha. */}
      <BottomBar
        user={user}
        headquartersId={headquartersId}
        onMore={() => setMoreOpen(true)}
      />
      {moreOpen && (
        <BottomSheet title="Tudo" onClose={close}>
          <ChurchMark />
          {!pending && (
            <Navigation
              user={user}
              headquartersId={headquartersId}
              onNavigate={close}
              grid
            />
          )}
          <Who
            user={user}
            roles={describeRoles(user, names)}
            onNavigate={close}
            sheet
          />
        </BottomSheet>
      )}

      {/* Celular: o cabeçalho compacto, com o voltar e o título ao rolar (ADR 0034). */}
      <TopBar />
      {/* Embaixo, espaço para a barra do celular não cobrir o fim da página. */}
      <main className="min-w-0 px-4 pt-2 pb-[calc(112px+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
      <FirstAccessTutorial user={user} />
    </div>
  );
}

function Navigation({
  user,
  headquartersId,
  onNavigate,
  grid = false,
}: {
  user: CurrentUser;
  headquartersId: string | null;
  onNavigate: () => void;
  /** Na folha "Mais" do celular: grade de 3 com ícones coloridos (ADR 0032). */
  grid?: boolean;
}) {
  const { pathname } = useLocation();
  const items = navigationFor(user, headquartersId);
  const active = activeItem(items, pathname);

  if (grid) {
    return (
      <nav aria-label="Principal">
        <ul className="grid grid-cols-3 gap-2">
          {items.map((item, index) => (
            <li
              key={item.to}
              style={{ '--i': index } as React.CSSProperties}
              className="motion-safe:animate-rise"
            >
              <Link
                to={item.to}
                viewTransition
                onClick={onNavigate}
                aria-current={item.to === active ? 'page' : undefined}
                className="grid min-h-22 content-start justify-items-center gap-1.5 rounded-[16px] px-1 py-3 text-center text-[13px] leading-tight font-bold active:bg-track aria-[current=page]:bg-gold-tint"
              >
                <span
                  className={`grid size-12 place-items-center rounded-2xl ${tintClass(tintFor(item.label))}`}
                >
                  <Icon name={item.icon} />
                </span>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label="Principal" className="grid gap-1">
      {items.map((item) => {
        const current = item.to === active;
        return (
          <Link
            key={item.to}
            to={item.to}
            viewTransition
            onClick={onNavigate}
            aria-current={current ? 'page' : undefined}
            className={`relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
              current
                ? 'bg-brand-soft text-white before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-gold'
                : 'text-on-brand-muted hover:bg-brand-soft hover:text-white'
            }`}
          >
            <span className={current ? 'text-gold' : undefined}>
              <Icon name={item.icon} />
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Quem está logado: a foto (ou as iniciais), o nome (ou o e-mail, enquanto não tem nome), os papéis e as ações da conta. */
function Who({
  user,
  roles,
  onNavigate,
  sheet = false,
}: {
  user: CurrentUser;
  roles: string[];
  onNavigate: () => void;
  /** Na folha "Mais" do celular: claro, como o resto da folha; o bloco marinho fica só no menu lateral do computador. */
  sheet?: boolean;
}) {
  const sessionManager = useSessionManager();
  const navigate = useNavigate();
  const name = displayName(user);

  async function logout() {
    await sessionManager.logout();
    void navigate('/entrar', { replace: true });
  }

  if (sheet) {
    // A pessoa em cima e as duas ações como linhas de uma lista, com filete entre elas; "Sair" em vermelho.
    const row =
      'flex min-h-12 w-full items-center gap-3 px-3 text-left text-[15px] font-semibold active:bg-track';
    const rowIcon =
      'grid size-8 flex-none place-items-center rounded-lg [&_svg]:size-[18px]';
    return (
      <section
        aria-label="Sua conta"
        className="grid gap-3 border-t border-hairline pt-4"
      >
        <div className="flex items-center gap-3 px-1">
          <Avatar
            userId={user.id}
            photoId={user.photoId}
            name={name}
            className="size-11 bg-gold font-semibold text-brand"
          />
          <div className="min-w-0">
            <strong className="block truncate font-bold">{name}</strong>
            <p className="truncate text-xs text-muted">
              {roles.length === 0 ? 'Nenhum papel atribuído' : roles.join(', ')}
            </p>
          </div>
        </div>
        <div className="divide-y divide-hairline overflow-hidden rounded-2xl ring-1 ring-hairline">
          <Link to="/conta" onClick={onNavigate} className={row}>
            <span className={`${rowIcon} bg-track`}>
              <Icon name="user" />
            </span>
            <span className="flex-1">Minha conta</span>
            <span className="text-muted [&_svg]:size-4">
              <Icon name="chevron" />
            </span>
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className={`${row} text-alert-ink`}
          >
            <span className={`${rowIcon} bg-alert-tint`}>
              <Icon name="logout" />
            </span>
            <span className="flex-1">Sair</span>
          </button>
        </div>
      </section>
    );
  }

  const action =
    'inline-flex min-h-11 flex-1 items-center justify-center rounded-lg px-2 text-sm font-medium whitespace-nowrap text-on-brand ring-1 ring-brand-line hover:bg-brand-soft';

  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center gap-3">
        <Avatar
          userId={user.id}
          photoId={user.photoId}
          name={name}
          className="size-10 bg-gold font-semibold text-brand"
        />
        <div className="min-w-0">
          <strong className="block truncate font-semibold text-white">
            {name}
          </strong>
          <ul className="text-xs text-on-brand-muted">
            {roles.length === 0 ? (
              <li>Nenhum papel atribuído</li>
            ) : (
              roles.map((role, index) => <li key={index}>{role}</li>)
            )}
          </ul>
        </div>
      </div>
      <div className="flex gap-2">
        <Link to="/conta" onClick={onNavigate} className={action}>
          Minha conta
        </Link>
        <button type="button" onClick={() => void logout()} className={action}>
          Sair
        </button>
      </div>
    </div>
  );
}
