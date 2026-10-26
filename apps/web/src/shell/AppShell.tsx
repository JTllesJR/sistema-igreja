import type { CurrentUser } from '@igreja/contracts';
import { useEffect, useId, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { ChurchMark } from '../ui/ChurchMark';
import { Icon } from '../ui/Icon';
import { describeRoles, navigationFor } from './navigation';

/**
 * Casca de quem está logado (ADR 0021, seção 10): menu lateral no computador; no celular, barra no topo com o menu
 * recolhível. É o mesmo menu nos dois, montado das permissões (`navigationFor`). Com senha temporária ainda não trocada o
 * menu some: até trocar, a API só atende a troca de senha, e um menu prometeria o que não abre.
 */
export function AppShell() {
  const session = useSession();
  if (session.status !== 'authenticated') return <Outlet />;
  return <Shell user={session.user} />;
}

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
  const sidebar = (
    <>
      {!pending && (
        <Navigation
          user={user}
          headquartersId={headquartersId}
          onNavigate={close}
        />
      )}
      <Who user={user} roles={describeRoles(user, names)} onNavigate={close} />
    </>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      {/* Computador: menu fixo à esquerda. */}
      <aside className="hidden border-r border-hairline bg-track px-3 py-5 lg:flex lg:flex-col lg:gap-6">
        <Brand />
        {sidebar}
      </aside>

      {/* Celular: barra no topo e menu que abre por cima do conteúdo. */}
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-hairline bg-surface pr-2 pl-4 lg:hidden">
        <span className="flex-1">
          <ChurchMark />
        </span>
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={() => setMenuOpen((open) => !open)}
          className="inline-flex size-11 items-center justify-center rounded-lg"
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
          className="sticky top-14 z-10 flex flex-col gap-6 border-b border-hairline bg-track px-3 py-4 lg:hidden"
        >
          {sidebar}
        </div>
      )}

      <main className="min-w-0 px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function Brand() {
  return (
    <div className="px-3">
      <ChurchMark />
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
  return (
    <nav aria-label="Principal" className="grid gap-0.5">
      {navigationFor(user, headquartersId).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex min-h-11 items-center gap-3 rounded-lg border px-3 font-medium ${
              isActive
                ? 'border-hairline bg-surface text-ink'
                : 'border-transparent text-soft-ink hover:text-ink'
            }`
          }
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/** Quem está logado, com papel e escopo, e as ações da conta. Sobre `track`, texto de apoio em `soft-ink` (contraste). */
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

  async function logout() {
    await sessionManager.logout();
    void navigate('/entrar', { replace: true });
  }

  return (
    <div className="mt-auto border-t border-hairline px-3 pt-3 text-sm">
      <strong className="block font-medium break-all">{user.email}</strong>
      <ul className="mt-0.5 text-xs text-soft-ink">
        {roles.length === 0 ? (
          <li>Nenhum papel atribuído</li>
        ) : (
          roles.map((role, index) => <li key={index}>{role}</li>)
        )}
      </ul>
      <div className="mt-2 flex flex-wrap gap-x-4">
        <NavLink
          to="/conta"
          onClick={onNavigate}
          className="inline-flex min-h-11 items-center font-medium text-soft-ink underline underline-offset-4 hover:text-ink"
        >
          Minha conta
        </NavLink>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex min-h-11 items-center font-medium text-soft-ink underline underline-offset-4 hover:text-ink"
        >
          Sair
        </button>
      </div>
    </div>
  );
}
