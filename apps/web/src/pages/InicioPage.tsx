import { Link } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { useHeadquartersId } from '../congregations/queries';
import { navigationFor } from '../shell/navigation';
import { Icon } from '../ui/Icon';
import { Notice } from '../ui/Notice';
import { cardClass } from '../ui/styles';

/**
 * Tela inicial. Por enquanto, atalhos para o que o papel da pessoa abre (os mesmos do menu). Os painéis por papel
 * (saldos, pedidos, membros por situação) entram na fatia 3 do plano de front-end.
 */
export function InicioPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const headquartersId = useHeadquartersId(
    user !== null && hasPermissionAnywhere(user, 'organization:read'),
  );
  if (user === null) return null;

  const shortcuts = navigationFor(user, headquartersId).filter(
    (i) => i.to !== '/',
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Início</h1>
        <p className="mt-1 text-sm text-muted">O que você pode fazer aqui.</p>
      </div>
      {shortcuts.length === 0 ? (
        <Notice>
          Sua conta ainda não tem nenhum papel com acesso a telas. Peça ao
          administrador da sua igreja para atribuir um.
        </Notice>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shortcuts.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                className={`${cardClass} flex h-full items-start gap-3 hover:border-control`}
              >
                <Icon name={item.icon} />
                <span>
                  <span className="block font-semibold">{item.label}</span>
                  <span className="mt-0.5 block text-sm text-muted">
                    {item.description}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
