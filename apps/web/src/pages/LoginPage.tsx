import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { ApiError } from '../auth/client';
import { safeRedirect } from '../auth/redirect';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { ChurchMark } from '../ui/ChurchMark';
import { ErrorAlert, Field } from '../ui/Field';
import { cardClass, fieldClass, primaryButtonClass } from '../ui/styles';

export function LoginPage() {
  const sessionManager = useSessionManager();
  const session = useSession();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const destination = safeRedirect(
    (location.state as { from?: unknown } | null)?.from,
  );
  if (session.status === 'authenticated') {
    // Com senha temporária, o único destino possível é a troca da senha.
    return (
      <Navigate
        to={session.user.mustChangePassword ? '/trocar-senha' : destination}
        replace
      />
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await sessionManager.login(email.trim(), password);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Não foi possível entrar. Tente novamente.',
      );
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="entrar"
      className={`${cardClass} mx-auto max-w-md sm:p-6`}
    >
      <div className="mb-5">
        <ChurchMark size="lg" />
      </div>
      <h1 id="entrar" className="text-xl font-semibold">
        Entrar
      </h1>
      <p className="mt-1 text-sm text-muted">
        Use o e-mail e a senha cadastrados na sua igreja.
      </p>

      <form
        onSubmit={(event) => void submit(event)}
        className="mt-5 space-y-4"
        noValidate
      >
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <Field id="email" label="E-mail">
          {(props) => (
            <input
              {...props}
              type="email"
              name="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <Field id="password" label="Senha">
          {(props) => (
            <input
              {...props}
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <button
          type="submit"
          disabled={pending || email.trim() === '' || password === ''}
          className={`${primaryButtonClass} w-full`}
        >
          {pending ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="mt-5 text-sm text-muted">
        Esqueceu a senha? Peça ao administrador da sua igreja para redefini-la.
      </p>
      <p className="mt-2 text-sm">
        <Link
          to="/andamento"
          className="inline-flex min-h-11 items-center text-soft-ink underline underline-offset-4"
        >
          Ver o andamento do sistema
        </Link>
      </p>
    </section>
  );
}
