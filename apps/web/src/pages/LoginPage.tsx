import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { ApiError } from '../auth/client';
import { safeRedirect } from '../auth/redirect';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { ChurchMark } from '../ui/ChurchMark';
import { ErrorAlert, Field } from '../ui/Field';
import { fieldClass, primaryButtonClass } from '../ui/styles';

/**
 * Entrada (ADR 0023): a tela inteira, com a faixa marinha do brasão à esquerda (no celular, no topo) e o formulário à
 * direita. O brilho dourado do fundo é só CSS, sem imagem extra.
 */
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
    <div className="min-h-screen bg-surface lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside
        className="relative flex items-center justify-center overflow-hidden bg-brand px-6 py-10 text-on-brand lg:min-h-screen lg:py-16"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 38%, rgb(212 175 55 / 0.22), transparent 55%), radial-gradient(circle at 15% 110%, rgb(42 59 96 / 0.9), transparent 50%)',
        }}
      >
        <div className="relative flex flex-col items-center gap-6 text-center">
          <ChurchMark size="lg" tone="dark" />
          <div
            aria-hidden="true"
            className="h-px w-24 bg-gradient-to-r from-transparent via-gold to-transparent"
          />
          <p className="max-w-xs text-sm leading-relaxed text-on-brand-muted">
            Membros, finanças e congregações da igreja em um só lugar.
          </p>
        </div>
      </aside>

      <main className="flex items-center justify-center px-6 py-10 lg:py-16">
        <section aria-labelledby="entrar" className="w-full max-w-sm">
          <p className="font-display text-sm font-semibold tracking-wide text-gold-ink">
            Bem-vindo
          </p>
          <h1 id="entrar" className="mt-1 text-3xl font-semibold">
            Entrar
          </h1>
          <p className="mt-2 text-sm text-muted">
            Use o e-mail e a senha cadastrados na sua igreja.
          </p>

          <form
            onSubmit={(event) => void submit(event)}
            className="mt-8 space-y-5"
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

          <div className="mt-8 space-y-2 border-t border-hairline pt-5 text-sm text-muted">
            <p>
              Esqueceu a senha? Peça ao administrador da sua igreja para
              redefini-la.
            </p>
            <p>
              <Link
                to="/andamento"
                className="inline-flex min-h-11 items-center text-soft-ink underline underline-offset-4 hover:text-ink"
              >
                Ver o andamento do sistema
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
