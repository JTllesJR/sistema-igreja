import { Link, Outlet } from 'react-router';
import { ChurchMark } from '../ui/ChurchMark';

/** Páginas abertas a quem não entrou (entrada, andamento): só o nome do sistema e o conteúdo, sem menu. */
export function PublicLayout() {
  return (
    <div className="min-h-screen">
      <header className="bg-brand text-on-brand [&_:focus-visible]:outline-gold">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-4">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-md text-lg font-semibold"
          >
            <ChurchMark tone="dark" />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
