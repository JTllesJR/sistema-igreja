import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useApis } from '../api/context';
import { ApiError } from '../auth/http';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import type { FieldErrors } from '../congregations/form';
import {
  emptyPasswordChangeForm,
  validatePasswordChange,
} from '../users/logic';
import { ErrorAlert, Field } from '../ui/Field';
import { PasswordInput } from '../ui/PasswordInput';
import { cardClass, primaryButtonClass } from '../ui/styles';

/**
 * Troca da PRÓPRIA senha. É também o destino obrigatório de quem entrou com senha temporária: até trocar, a API recusa
 * todo o resto (ADR 0014). As senhas vivem só no estado desta tela e são apagadas ao enviar.
 */
export function TrocarSenhaPage() {
  const { account } = useApis();
  const sessionManager = useSessionManager();
  const session = useSession();
  const navigate = useNavigate();
  const forced =
    session.status === 'authenticated' && session.user.mustChangePassword;
  // A senha temporária que a pessoa acabou de digitar no login (só em memória). Sem ela (a página foi recarregada), o
  // campo aparece para ser digitado de novo.
  const temporary = forced ? sessionManager.getTemporaryPassword() : null;
  const [form, setForm] = useState(() => ({
    ...emptyPasswordChangeForm(),
    currentPassword: temporary ?? '',
  }));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSummary(null);

    const found = validatePasswordChange(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setPending(true);
    try {
      await account.changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      // Apaga as senhas da memória (da tela e da sessão) antes de qualquer outra coisa.
      setForm(emptyPasswordChangeForm());
      sessionManager.forgetTemporaryPassword();
      await sessionManager.reloadUser();
      void navigate('/', { replace: true });
    } catch (error) {
      setForm((f) => ({ ...f, newPassword: '', confirmation: '' }));
      setSummary(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível trocar a senha. Tente novamente.',
      );
      setPending(false);
    }
  }

  const set = (key: keyof typeof form, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <section
      aria-labelledby="trocar-senha"
      className={`${cardClass} mx-auto max-w-md sm:p-6`}
    >
      <h1 id="trocar-senha" className="text-xl font-semibold">
        {forced ? 'Escolha a sua senha' : 'Trocar a senha'}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {forced
          ? 'Você entrou com uma senha temporária. Escolha uma senha só sua para continuar.'
          : 'Ao trocar, os outros aparelhos em que você está logado são desconectados.'}
      </p>

      <form
        onSubmit={(e) => void submit(e)}
        noValidate
        className="mt-5 space-y-4"
      >
        {summary && <ErrorAlert>{summary}</ErrorAlert>}

        {temporary ? (
          <p className="text-sm text-soft-ink">
            Usamos a senha temporária com que você acabou de entrar. Falta só
            escolher a nova.
          </p>
        ) : (
          <Field
            id="senha-atual"
            label={forced ? 'Senha temporária' : 'Senha atual'}
            error={errors['currentPassword']}
          >
            {(props) => (
              <PasswordInput
                {...props}
                // A temporária não é a senha salva no navegador: "one-time-code" evita que o gerenciador de senhas
                // cole outra no lugar.
                autoComplete={forced ? 'one-time-code' : 'current-password'}
                value={form.currentPassword}
                onChange={(e) => set('currentPassword', e.target.value)}
              />
            )}
          </Field>
        )}
        <Field
          id="senha-nova"
          label="Nova senha"
          hint="De 10 a 128 caracteres. Uma frase longa funciona melhor que símbolos."
          error={errors['newPassword']}
        >
          {(props) => (
            <PasswordInput
              {...props}
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => set('newPassword', e.target.value)}
            />
          )}
        </Field>
        <Field
          id="senha-confirmacao"
          label="Repita a nova senha"
          error={errors['confirmation']}
        >
          {(props) => (
            <PasswordInput
              {...props}
              autoComplete="new-password"
              value={form.confirmation}
              onChange={(e) => set('confirmation', e.target.value)}
            />
          )}
        </Field>

        <button
          type="submit"
          disabled={pending}
          className={`${primaryButtonClass} w-full`}
        >
          {pending ? 'Salvando…' : 'Trocar a senha'}
        </button>
      </form>
    </section>
  );
}
