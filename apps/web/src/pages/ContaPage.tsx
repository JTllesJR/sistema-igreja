import { Link, useNavigate } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { describeRoles } from '../shell/navigation';
import { cardClass, secondaryButtonClass } from '../ui/styles';

export function ContaPage() {
  const sessionManager = useSessionManager();
  const session = useSession();
  const navigate = useNavigate();
  const user = session.status === 'authenticated' ? session.user : null;
  const congregations = useCongregations(
    user !== null && hasPermissionAnywhere(user, 'organization:read'),
  );

  // O RequireAuth já garante isso; a checagem estreita o tipo e protege contra uso fora dele.
  if (user === null) return null;
  const roles = describeRoles(
    user,
    new Map((congregations.data ?? []).map((c) => [c.id, c.name])),
  );

  async function sair() {
    await sessionManager.logout();
    void navigate('/entrar', { replace: true });
  }

  return (
    <section
      aria-labelledby="conta"
      className={`${cardClass} mx-auto max-w-md sm:p-6`}
    >
      <h1 id="conta" className="text-xl font-semibold">
        Minha conta
      </h1>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-muted">E-mail</dt>
          <dd className="font-medium break-all">{user.email}</dd>
        </div>
        <div>
          <dt className="text-muted">Papéis</dt>
          <dd>
            {roles.length === 0 ? (
              <span className="text-soft-ink">Nenhum papel atribuído.</span>
            ) : (
              <ul className="mt-1 space-y-1 font-medium">
                {roles.map((role, index) => (
                  <li key={index}>{role}</li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
      <div className="mt-6 grid gap-3">
        <Link to="/trocar-senha" className={secondaryButtonClass}>
          Trocar a senha
        </Link>
        <button
          type="button"
          onClick={() => void sair()}
          className={secondaryButtonClass}
        >
          Sair
        </button>
      </div>
    </section>
  );
}
