import type { Contributor, CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { hasPermission } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { describeApiError, type FieldErrors } from '../congregations/form';
import {
  emptyEntryForm,
  toExpenseRequest,
  toIncomeRequest,
  validateEntry,
  type EntryForm,
} from '../finance/logic';
import {
  useAccounts,
  useCategories,
  useContributorSearch,
  useFinanceMutations,
} from '../finance/queries';
import { ErrorAlert, Field } from '../ui/Field';
import { MoneyField } from '../ui/MoneyField';
import { Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

type Mode = 'income' | 'expense';

const TEXT = {
  income: {
    title: 'Nova entrada',
    intro: 'Dízimo, oferta ou outra entrada. Vale na hora.',
    submit: 'Registrar a entrada',
    saved: 'Entrada registrada.',
  },
  expense: {
    title: 'Pedir saída',
    intro:
      'Toda saída aguarda a aprovação da sede antes de contar no saldo (o pedido aparece na fila da sede).',
    submit: 'Enviar o pedido',
    saved: 'Pedido de saída enviado. Ele aguarda a aprovação da sede.',
  },
} as const;

/** UC-12 (entrada) e UC-13 (pedir saída). Depois de enviar, volta para a lista com a confirmação. */
export function LancamentoFormPage({ mode }: { mode: Mode }) {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <EntryFormScreen mode={mode} user={session.user} />;
}

function EntryFormScreen({ mode, user }: { mode: Mode; user: CurrentUser }) {
  const navigate = useNavigate();
  const accounts = useAccounts();
  const categories = useCategories();
  const { recordIncome, requestExpense } = useFinanceMutations();
  const mutation = mode === 'income' ? recordIncome : requestExpense;
  const [form, setForm] = useState<EntryForm>(emptyEntryForm());
  const [member, setMember] = useState<Contributor | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [summary, setSummary] = useState<string | null>(null);
  const text = TEXT[mode];

  // Só contas ativas em que a pessoa lança, e só categorias do sentido certo (a API recusaria as outras).
  const usable = (accounts.data ?? []).filter(
    (a) =>
      a.status === 'ACTIVE' &&
      hasPermission(user, 'finance:write', a.congregationId),
  );
  const direction = mode === 'income' ? 'IN' : 'OUT';
  const options = (categories.data ?? []).filter(
    (c) => c.status === 'ACTIVE' && c.direction === direction,
  );
  const account = usable.find((a) => a.id === form.accountId);
  // Ligar a um membro revela quem contribuiu: só para quem pode ver isso na congregação da conta.
  const canLinkMember =
    mode === 'income' &&
    account !== undefined &&
    hasPermission(user, 'finance:read-individual', account.congregationId);

  const set = (key: keyof EntryForm, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  function submit(event: FormEvent) {
    event.preventDefault();
    setSummary(null);
    const filled = {
      ...form,
      memberId: canLinkMember && member ? member.id : '',
    };
    const found = validateEntry(filled, { needsCategory: true });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setSummary('Corrija os campos destacados e tente de novo.');
      return;
    }
    const done = {
      onSuccess: () =>
        void navigate('/financeiro/lancamentos', {
          state: { notice: text.saved },
        }),
      onError: (error: unknown) => {
        if (!(error instanceof ApiError)) {
          setSummary('Não foi possível enviar. Tente novamente.');
          return;
        }
        const described = describeApiError(error);
        setErrors(described.fields);
        setSummary(described.summary);
      },
    };
    if (mode === 'income') recordIncome.mutate(toIncomeRequest(filled), done);
    else requestExpense.mutate(toExpenseRequest(filled), done);
  }

  if (accounts.isSuccess && usable.length === 0) {
    return (
      <section className={`${cardClass} max-w-2xl space-y-3`}>
        <h1 className="text-xl font-semibold">{text.title}</h1>
        <Notice>
          Não há conta ativa em que você possa lançar. Crie uma conta em{' '}
          <Link to="/financeiro/contas" className="underline">
            Contas e categorias
          </Link>{' '}
          ou peça a quem administra a igreja.
        </Notice>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="titulo-lancamento"
      className={`${cardClass} max-w-2xl sm:p-6`}
    >
      <h1 id="titulo-lancamento" className="text-xl font-semibold">
        {text.title}
      </h1>
      <p className="mt-1 text-sm text-muted">{text.intro}</p>

      <form onSubmit={submit} noValidate className="mt-5 space-y-4">
        {summary && <ErrorAlert>{summary}</ErrorAlert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="lanc-conta" label="Conta" error={errors['accountId']}>
            {(props) => (
              <select
                {...props}
                value={form.accountId}
                onChange={(e) => set('accountId', e.target.value)}
                className={fieldClass}
              >
                <option value="">Escolha…</option>
                {usable.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field
            id="lanc-categoria"
            label="Categoria"
            error={errors['categoryId']}
            hint={
              options.length === 0 && categories.isSuccess
                ? 'Nenhuma categoria deste tipo. Crie em Contas e categorias.'
                : undefined
            }
          >
            {(props) => (
              <select
                {...props}
                value={form.categoryId}
                onChange={(e) => set('categoryId', e.target.value)}
                className={fieldClass}
              >
                <option value="">Escolha…</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <MoneyField
            id="lanc-valor"
            value={form.amount}
            error={errors['amountCents']}
            onChange={(v) => set('amount', v)}
          />
          <Field id="lanc-data" label="Data" error={errors['occurredOn']}>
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
          id="lanc-descricao"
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

        {canLinkMember && <MemberPicker member={member} onChange={setMember} />}

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="submit"
            disabled={mutation.isPending}
            className={primaryButtonClass}
          >
            {mutation.isPending ? 'Enviando…' : text.submit}
          </button>
          <Link to="/financeiro/lancamentos" className={secondaryButtonClass}>
            Voltar
          </Link>
        </div>
      </form>
    </section>
  );
}

/**
 * Quem contribuiu (opcional: sem membro, o dízimo é anônimo). A busca é mínima (nome e congregação) e cada busca é uma
 * leitura registrada na trilha, por isso só pergunta a partir de 2 letras.
 */
function MemberPicker({
  member,
  onChange,
}: {
  member: Contributor | null;
  onChange: (member: Contributor | null) => void;
}) {
  const [term, setTerm] = useState('');
  const results = useContributorSearch(term, member === null);

  if (member) {
    return (
      <div className="rounded-lg border border-hairline p-3 text-sm">
        <p className="text-muted">Membro</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">{member.fullName}</span>
          <button
            type="button"
            className={smallButtonClass}
            onClick={() => onChange(null)}
          >
            Tirar o membro
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Field
        id="lanc-membro"
        label="Membro (opcional)"
        hint="Deixe em branco para entrada anônima. Digite ao menos 2 letras do nome."
      >
        {(props) => (
          <input
            {...props}
            type="search"
            value={term}
            autoComplete="off"
            onChange={(e) => setTerm(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      {results.data && (
        <ul
          aria-label="Membros encontrados"
          className="divide-y divide-hairline rounded-lg border border-hairline"
        >
          {results.data.length === 0 ? (
            <li className="p-3 text-sm text-soft-ink">Ninguém encontrado.</li>
          ) : (
            results.data.map((found) => (
              <li key={found.id}>
                <button
                  type="button"
                  onClick={() => onChange(found)}
                  className="flex min-h-11 w-full items-center px-3 text-left hover:bg-canvas"
                >
                  {found.fullName}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
