import { Link, useLocation } from 'react-router';
import { ApiError } from '../auth/http';
import { ErrorAlert } from '../ui/Field';
import { Badge, Notice } from '../ui/Notice';
import { cardClass, primaryButtonClass } from '../ui/styles';
import { useRoles } from '../users/queries';

/** UC-02, ADR 0019: os papéis da igreja. Os padrões só se consultam; os personalizados se criam, alteram e excluem. */
export function PapeisPage() {
  const roles = useRoles();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Papéis</h1>
          <p className="mt-1 text-sm text-muted">
            O que cada papel deixa fazer. Quem recebe um papel o recebe para a
            igreja toda ou para uma congregação, na tela de usuários.
          </p>
        </div>
        <Link to="/papeis/novo" className={primaryButtonClass}>
          Novo papel
        </Link>
      </div>

      {notice && (
        <div role="status">
          <Notice>{notice}</Notice>
        </div>
      )}

      <Notice>
        Os papéis padrão (Administrador, Dirigente, Secretário, Tesoureiro e
        Diretoria) não se alteram. Para outra combinação, crie um papel
        personalizado.
      </Notice>

      {roles.isPending ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : roles.isError ? (
        <ErrorAlert>
          {roles.error instanceof ApiError
            ? roles.error.message
            : 'Não foi possível carregar os papéis.'}
        </ErrorAlert>
      ) : (
        <ul aria-label="Papéis" className="grid gap-3 sm:grid-cols-2">
          {roles.data.map((role) => (
            <li key={role.id}>
              <Link
                to={`/papeis/${role.id}`}
                className={`${cardClass} flex h-full flex-col gap-1 hover:border-control`}
              >
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {role.name}
                  {role.isSystem ? (
                    <Badge>Papel padrão</Badge>
                  ) : (
                    <Badge tone="info">Personalizado</Badge>
                  )}
                </span>
                <span className="text-sm text-muted">
                  {role.permissions.includes('*')
                    ? 'Todas as permissões'
                    : role.permissions.length === 1
                      ? '1 permissão'
                      : `${role.permissions.length} permissões`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
