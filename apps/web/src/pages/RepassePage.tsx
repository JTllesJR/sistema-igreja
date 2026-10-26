import type { CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { hasPermission, hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { describeApiError, type FieldErrors } from '../congregations/form';
import { useCongregations } from '../congregations/queries';
import {
  emptyEntryForm,
  toTransferRequest,
  validateTransfer,
  type TransferForm,
} from '../finance/logic';
import {
  useAccounts,
  useFinanceMutations,
  useTransferDestinations,
} from '../finance/queries';
import { ErrorAlert, Field } from '../ui/Field';
import { MoneyField } from '../ui/MoneyField';
import { Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';

/**
 * Repasse entre uma congregação e a sede (ADR 0015, item 5). Os destinos possíveis vêm da API, que aplica a regra (da
 * sede para as congregações, ou de uma congregação para a sede). Nasce pendente: a sede aprova as duas pernas juntas.
 */
export function RepassePage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <TransferScreen user={session.user} />;
}

function TransferScreen({ user }: { user: CurrentUser }) {
  const navigate = useNavigate();
  const accounts = useAccounts();
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const { requestTransfer } = useFinanceMutations();
  const [form, setForm] = useState<TransferForm>({
    ...emptyEntryForm(),
    toAccountId: '',
  });
  const destinations = useTransferDestinations(form.accountId);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [summary, setSummary] = useState<string | null>(null);

  const congregationName = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const origins = (accounts.data ?? []).filter(
    (a) =>
      a.status === 'ACTIVE' &&
      hasPermission(user, 'finance:write', a.congregationId),
  );
  const set = (key: keyof TransferForm, value: string) =>
    setForm((f) => ({
      ...f,
      [key]: value,
      // Trocar a origem muda os destinos possíveis: o escolhido antes pode não valer mais.
      ...(key === 'accountId' ? { toAccountId: '' } : {}),
    }));

  function submit(event: FormEvent) {
    event.preventDefault();
    setSummary(null);
    const found = validateTransfer(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setSummary('Corrija os campos destacados e tente de novo.');
      return;
    }
    requestTransfer.mutate(toTransferRequest(form), {
      onSuccess: () =>
        void navigate('/financeiro/lancamentos', {
          state: {
            notice:
              'Pedido de repasse enviado. Ele aguarda a aprovação da sede.',
          },
        }),
      onError: (error) => {
        if (!(error instanceof ApiError)) {
          setSummary('Não foi possível enviar. Tente novamente.');
          return;
        }
        const described = describeApiError(error);
        setErrors(described.fields);
        setSummary(described.summary);
      },
    });
  }

  return (
    <section
      aria-labelledby="titulo-repasse"
      className={`${cardClass} max-w-2xl sm:p-6`}
    >
      <h1 id="titulo-repasse" className="text-xl font-semibold">
        Pedir repasse
      </h1>
      <p className="mt-1 text-sm text-muted">
        Dinheiro que vai da sede para uma congregação, ou de uma congregação
        para a sede. Não é receita nem despesa, e só vale depois que a sede
        aprovar.
      </p>

      <form onSubmit={submit} noValidate className="mt-5 space-y-4">
        {summary && <ErrorAlert>{summary}</ErrorAlert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="repasse-origem"
            label="Sai de"
            error={errors['fromAccountId']}
          >
            {(props) => (
              <select
                {...props}
                value={form.accountId}
                onChange={(e) => set('accountId', e.target.value)}
                className={fieldClass}
              >
                <option value="">Escolha…</option>
                {origins.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {congregationName.get(a.congregationId) ?? ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field
            id="repasse-destino"
            label="Entra em"
            error={errors['toAccountId']}
            hint={
              form.accountId === ''
                ? 'Escolha antes a conta de origem.'
                : destinations.data?.length === 0
                  ? 'Nenhuma conta ativa no destino. Peça para criarem uma.'
                  : undefined
            }
          >
            {(props) => (
              <select
                {...props}
                value={form.toAccountId}
                disabled={form.accountId === ''}
                onChange={(e) => set('toAccountId', e.target.value)}
                className={fieldClass}
              >
                <option value="">Escolha…</option>
                {(destinations.data ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {congregationName.get(a.congregationId) ?? ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <MoneyField
            id="repasse-valor"
            value={form.amount}
            error={errors['amountCents']}
            onChange={(v) => set('amount', v)}
          />
          <Field id="repasse-data" label="Data" error={errors['occurredOn']}>
            {(props) => (
              <input
                {...props}
                type="date"
                value={form.occurredOn}
                onChange={(e) => set('occurredOn', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
        </div>
        <Field
          id="repasse-descricao"
          label="Descrição (opcional)"
          error={errors['description']}
        >
          {(props) => (
            <input
              {...props}
              value={form.description}
              maxLength={300}
              onChange={(e) => set('description', e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        {origins.length === 0 && accounts.isSuccess && (
          <Notice>Não há conta ativa em que você possa lançar.</Notice>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="submit"
            disabled={requestTransfer.isPending}
            className={primaryButtonClass}
          >
            {requestTransfer.isPending ? 'Enviando…' : 'Enviar o pedido'}
          </button>
          <Link to="/financeiro/lancamentos" className={secondaryButtonClass}>
            Voltar
          </Link>
        </div>
      </form>
    </section>
  );
}
