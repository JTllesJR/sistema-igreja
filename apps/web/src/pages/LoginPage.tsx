import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { ApiError } from '../auth/client';
import { safeRedirect } from '../auth/redirect';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { ChurchMark } from '../ui/ChurchMark';
import { ErrorAlert, Field } from '../ui/Field';
import { PasswordInput } from '../ui/PasswordInput';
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
    <div className="flex min-h-dvh flex-col bg-brand lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:bg-surface">
      {/* No celular, uma faixa baixa (brasão pequeno e o nome): o formulário aparece inteiro sem rolar. */}
      <aside
        className="relative flex items-center overflow-hidden bg-brand px-6 pt-[max(24px,env(safe-area-inset-top))] pb-10 text-on-brand lg:min-h-dvh lg:justify-center lg:py-16"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 38%, rgb(212 175 55 / 0.22), transparent 55%), radial-gradient(circle at 15% 110%, rgb(42 59 96 / 0.9), transparent 50%)',
        }}
      >
        <div className="relative lg:hidden [&_img]:h-14">
          <ChurchMark tone="dark" />
        </div>
        <div className="relative hidden flex-col items-center gap-6 text-center lg:flex">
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

      {/* A folha branca sobe por cima da faixa, como nos apps de celular; no computador é a coluna da direita. */}
      <main className="relative -mt-4 flex flex-1 justify-center rounded-t-[26px] bg-surface px-6 pt-7 pb-[max(24px,env(safe-area-inset-bottom))] lg:mt-0 lg:items-center lg:rounded-none lg:py-16">
        <section aria-labelledby="entrar" className="w-full max-w-sm">
          <p className="font-display text-sm font-semibold tracking-wide text-gold-ink">
            Bem-vindo
          </p>
          <h1 id="entrar" className="mt-1 text-2xl font-semibold lg:text-3xl">
            Entrar
          </h1>
          <p className="mt-2 text-sm text-muted">
            Use o e-mail e a senha cadastrados na sua igreja.
          </p>

          <form
            onSubmit={(event) => void submit(event)}
            className="mt-6 space-y-4 lg:mt-8 lg:space-y-5"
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
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={fieldClass}
                />
              )}
            </Field>
            <Field id="password" label="Senha">
              {(props) => (
                <PasswordInput
                  {...props}
                  name="password"
                  autoComplete="current-password"
                  enterKeyHint="go"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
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

          <div className="mt-6 space-y-2 border-t border-hairline pt-5 text-sm text-muted">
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
