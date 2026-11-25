import type { CurrentUser } from '@igreja/contracts';
import { useEffect, useId, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { ChurchMark } from '../ui/ChurchMark';
import { Icon } from '../ui/Icon';
import { FirstAccessTutorial } from '../tutorial/Tutorial';
import { Avatar } from '../users/Avatar';
import { displayName } from '../users/logic';
import { activeItem, describeRoles, navigationFor } from './navigation';

/**
 * Casca de quem está logado (ADR 0021, seção 10; identidade no ADR 0023). No computador, o menu lateral marinho tem a altura
 * da tela: o menu rola por dentro e "Minha conta" e "Sair" ficam sempre à vista no rodapé. No celular, faixa marinha no topo
 * com o menu recolhível. Com senha temporária ainda não trocada o menu some: até trocar, a API só atende a troca de senha.
 */
export function AppShell() {
  const session = useSession();
  if (session.status !== 'authenticated') return <Outlet />;
  return <Shell user={session.user} />;
}

// Dentro do marinho, o contorno de foco do teclado é dourado: o escuro padrão sumiria no fundo.
const onBrand = '[&_:focus-visible]:outline-gold';

function Shell({ user }: { user: CurrentUser }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const names = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const headquartersId =
    congregations.data?.find((c) => c.isHeadquarters)?.id ?? null;
  const pending = user.mustChangePassword;

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  // Escolher um destino fecha o menu do celular (no computador, o menu nem abre e fechar não muda nada).
  const close = () => setMenuOpen(false);
  const navigation = !pending && (
    <Navigation
      user={user}
      headquartersId={headquartersId}
      onNavigate={close}
    />
  );
  const who = (
    <Who user={user} roles={describeRoles(user, names)} onNavigate={close} />
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr] print:block">
      {/* Computador: menu fixo à esquerda, da altura da tela. */}
      <aside
        className={`sticky top-0 hidden h-screen flex-col bg-brand text-on-brand lg:flex print:hidden ${onBrand}`}
      >
        <Link to="/" className="block border-b border-brand-line px-5 py-5">
          <ChurchMark tone="dark" />
        </Link>
        <div className="flex-1 overflow-y-auto px-3 py-4">{navigation}</div>
        <div className="border-t border-brand-line px-4 py-4">{who}</div>
      </aside>

      {/* Celular: faixa no topo e menu que abre por cima do conteúdo. */}
      <header
        className={`sticky top-0 z-20 flex h-16 items-center gap-3 bg-brand pr-2 pl-4 text-on-brand lg:hidden print:hidden ${onBrand}`}
      >
        <Link to="/" className="flex-1" onClick={close}>
          <ChurchMark tone="dark" />
        </Link>
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={() => setMenuOpen((open) => !open)}
          className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-brand-soft"
        >
          <Icon name={menuOpen ? 'close' : 'menu'} />
          <span className="sr-only">
            {menuOpen ? 'Fechar o menu' : 'Abrir o menu'}
          </span>
        </button>
      </header>
      {menuOpen && (
        <div
          id={menuId}
          className={`fixed inset-x-0 top-16 bottom-0 z-20 flex flex-col overflow-y-auto bg-brand text-on-brand lg:hidden ${onBrand}`}
        >
          <div className="flex-1 px-3 py-4">{navigation}</div>
          <div className="border-t border-brand-line px-4 py-4">{who}</div>
        </div>
      )}

      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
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
}: {
  user: CurrentUser;
  headquartersId: string | null;
  onNavigate: () => void;
}) {
  const { pathname } = useLocation();
  const items = navigationFor(user, headquartersId);
  const active = activeItem(items, pathname);

  return (
    <nav aria-label="Principal" className="grid gap-1">
      {items.map((item) => {
        const current = item.to === active;
        return (
          <Link
            key={item.to}
            to={item.to}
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
}: {
  user: CurrentUser;
  roles: string[];
  onNavigate: () => void;
}) {
  const sessionManager = useSessionManager();
  const navigate = useNavigate();
  const name = displayName(user);

  async function logout() {
    await sessionManager.logout();
    void navigate('/entrar', { replace: true });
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
