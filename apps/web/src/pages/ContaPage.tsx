import type { CurrentUser } from '@igreja/contracts';
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useApis } from '../api/context';
import { ApiError } from '../auth/http';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { describeRoles } from '../shell/navigation';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';
import { displayName, initials } from '../users/logic';

export function ContaPage() {
  const session = useSession();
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

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className={`${cardClass} flex items-center gap-4 sm:p-6`}>
        <span
          aria-hidden="true"
          className="flex size-16 flex-none items-center justify-center rounded-full bg-brand text-xl font-semibold text-gold"
        >
          {initials(displayName(user))}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">
            {displayName(user)}
          </h1>
          <p className="text-sm break-all text-muted">{user.email}</p>
        </div>
      </section>

      {user.name === null && (
        <Notice tone="warn">
          Você ainda não informou o seu nome. Preencha abaixo: é como você vai
          aparecer para as outras pessoas (em vez do e-mail).
        </Notice>
      )}

      <NameForm user={user} />

      <section aria-labelledby="papeis" className={`${cardClass} sm:p-6`}>
        <h2 id="papeis" className="font-semibold">
          Seus papéis
        </h2>
        {roles.length === 0 ? (
          <p className="mt-2 text-sm text-soft-ink">Nenhum papel atribuído.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm font-medium">
            {roles.map((role, index) => (
              <li key={index}>{role}</li>
            ))}
          </ul>
        )}
      </section>

      <AccountActions />
    </div>
  );
}

function NameForm({ user }: { user: CurrentUser }) {
  const { account } = useApis();
  const sessionManager = useSessionManager();
  const [name, setName] = useState(user.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const rename = useMutation({
    mutationFn: (value: string) => account.rename(value),
    // A casca e o início leem o nome da sessão: recarrega quem está logado.
    onSuccess: () => sessionManager.reloadUser(),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    if (name.trim().length < 2) {
      setError('Informe o nome (ao menos 2 letras).');
      return;
    }
    setError(null);
    rename.mutate(name, {
      onSuccess: () => setSaved(true),
      onError: (e) =>
        setError(
          e instanceof ApiError
            ? e.message
            : 'Não foi possível salvar. Tente novamente.',
        ),
    });
  }

  return (
    <section aria-labelledby="seu-nome" className={`${cardClass} sm:p-6`}>
      <h2 id="seu-nome" className="font-semibold">
        Seu nome
      </h2>
      <form
        onSubmit={submit}
        noValidate
        className="mt-3 flex flex-wrap items-start gap-3"
      >
        <div className="min-w-0 flex-1">
          <Field
            id="conta-nome"
            label="Nome"
            hint="Como você aparece nas telas."
            error={error ?? undefined}
          >
            {(props) => (
              <input
                {...props}
                autoComplete="name"
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
        </div>
        <button
          type="submit"
          disabled={rename.isPending}
          // Alinhado à caixa de texto (abaixo do rótulo), não à dica embaixo dela; no celular, vai para a linha de baixo.
          className={`${primaryButtonClass} w-full sm:mt-6 sm:w-auto`}
        >
          {rename.isPending ? 'Salvando…' : 'Salvar o nome'}
        </button>
      </form>
      {saved && (
        <div role="status" className="mt-3">
          <Notice>Nome salvo.</Notice>
        </div>
      )}
    </section>
  );
}

function AccountActions() {
  const sessionManager = useSessionManager();
  const navigate = useNavigate();

  async function sair() {
    await sessionManager.logout();
    void navigate('/entrar', { replace: true });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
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
  );
}
