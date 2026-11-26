import type { Account, Category, CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { hasPermission, hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { describeApiError, type FieldErrors } from '../congregations/form';
import { useCongregations } from '../congregations/queries';
import {
  emptyEntryForm,
  toOpeningBalanceRequest,
  validateEntry,
} from '../finance/logic';
import {
  useAccounts,
  useCategories,
  useFinanceMutations,
} from '../finance/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { ActionSheet } from '../ui/MobileSheets';
import { MoneyField } from '../ui/MoneyField';
import { formatMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

const KIND_LABELS: Readonly<Record<Account['kind'], string>> = {
  CASH: 'Caixa',
  BANK: 'Banco',
};

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** Contas (caixa e banco) com o saldo confirmado, e as categorias da igreja (UC-11). */
export function ContasPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Contas e categorias</h1>
        <p className="mt-1 text-sm text-muted">
          O saldo mostrado é o confirmado: pedidos que aguardam a sede ainda não
          contam.
        </p>
      </div>
      <AccountsCard user={session.user} />
      <CategoriesCard user={session.user} />
    </div>
  );
}

// ---- Contas ------------------------------------------------------------------------------------------------------

type AccountAction =
  | { kind: 'rename'; account: Account }
  | { kind: 'archive'; account: Account }
  | { kind: 'opening'; account: Account };

function AccountsCard({ user }: { user: CurrentUser }) {
  const [showArchived, setShowArchived] = useState(false);
  const accounts = useAccounts(showArchived);
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const [action, setAction] = useState<AccountAction | null>(null);
  const names = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const canWrite = (account: Account) =>
    hasPermission(user, 'finance:write', account.congregationId);

  return (
    <section aria-labelledby="contas" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="contas" className="text-lg font-semibold">
          Contas
        </h2>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="size-4"
          />
          Mostrar arquivadas
        </label>
      </div>

      {accounts.isPending ? (
        <p role="status" className="mt-3 text-sm text-muted">
          Carregando…
        </p>
      ) : accounts.isError ? (
        <div className="mt-3">
          <ErrorAlert>{errorText(accounts.error)}</ErrorAlert>
        </div>
      ) : accounts.data.length === 0 ? (
        <p className="mt-3 text-sm text-soft-ink">
          Nenhuma conta ainda. Crie a primeira abaixo.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-hairline">
          {accounts.data.map((account) => (
            <li
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {account.name}{' '}
                  {account.status === 'ARCHIVED' && <Badge>Arquivada</Badge>}
                </p>
                <p className="text-sm text-muted">
                  {KIND_LABELS[account.kind]} ·{' '}
                  {names.get(account.congregationId) ?? 'Congregação'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-2 font-semibold whitespace-nowrap">
                  {formatMoney(account.balanceCents)}
                </span>
                {canWrite(account) && (
                  // `contents`: no computador os botões seguem na mesma linha do saldo.
                  <ActionSheet title={account.name} className="contents">
                    {account.status === 'ACTIVE' && (
                      <button
                        type="button"
                        className={smallButtonClass}
                        onClick={() => setAction({ kind: 'opening', account })}
                      >
                        Saldo inicial
                      </button>
                    )}
                    <button
                      type="button"
                      className={smallButtonClass}
                      onClick={() => setAction({ kind: 'rename', account })}
                    >
                      Renomear
                    </button>
                    <button
                      type="button"
                      className={smallButtonClass}
                      onClick={() => setAction({ kind: 'archive', account })}
                    >
                      {account.status === 'ACTIVE' ? 'Arquivar' : 'Reativar'}
                    </button>
                  </ActionSheet>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <NewAccountForm user={user} congregationNames={names} />

      {action?.kind === 'rename' && (
        <RenameDialog
          account={action.account}
          onClose={() => setAction(null)}
        />
      )}
      {action?.kind === 'archive' && (
        <ArchiveDialog
          account={action.account}
          onClose={() => setAction(null)}
        />
      )}
      {action?.kind === 'opening' && (
        <OpeningBalanceDialog
          account={action.account}
          onClose={() => setAction(null)}
        />
      )}
    </section>
  );
}

function NewAccountForm({
  user,
  congregationNames,
}: {
  user: CurrentUser;
  congregationNames: ReadonlyMap<string, string>;
}) {
  const { createAccount } = useFinanceMutations();
  // Só as congregações em que a pessoa lança (a API recusa as outras com 403).
  const options = [...congregationNames].filter(([id]) =>
    hasPermission(user, 'finance:write', id),
  );
  const [congregationId, setCongregationId] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Account['kind']>('CASH');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [summary, setSummary] = useState<string | null>(null);

  if (options.length === 0) return null;
  const chosen = congregationId || options[0]![0];

  function submit(event: FormEvent) {
    event.preventDefault();
    setSummary(null);
    if (name.trim() === '') {
      setErrors({ name: 'Informe o nome da conta.' });
      return;
    }
    setErrors({});
    createAccount.mutate(
      { congregationId: chosen, name: name.trim(), kind },
      {
        onSuccess: () => setName(''),
        onError: (error) => {
          if (!(error instanceof ApiError)) return setSummary(errorText(error));
          const described = describeApiError(error);
          setErrors(described.fields);
          setSummary(described.summary);
        },
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-3 border-t border-hairline pt-4"
    >
      <h3 className="font-semibold">Nova conta</h3>
      {summary && <ErrorAlert>{summary}</ErrorAlert>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="conta-nome" label="Nome" error={errors['name']}>
          {(props) => (
            <input
              {...props}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Caixa da tesouraria"
              className={fieldClass}
            />
          )}
        </Field>
        <Field id="conta-tipo" label="Tipo">
          {(props) => (
            <select
              {...props}
              value={kind}
              onChange={(e) => setKind(e.target.value as Account['kind'])}
              className={fieldClass}
            >
              <option value="CASH">Caixa</option>
              <option value="BANK">Banco</option>
            </select>
          )}
        </Field>
        <Field id="conta-congregacao" label="Congregação">
          {(props) => (
            <select
              {...props}
              value={chosen}
              onChange={(e) => setCongregationId(e.target.value)}
              className={fieldClass}
            >
              {options.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <button
        type="submit"
        disabled={createAccount.isPending}
        className={primaryButtonClass}
      >
        {createAccount.isPending ? 'Criando…' : 'Criar conta'}
      </button>
    </form>
  );
}

function RenameDialog({
  account,
  onClose,
}: {
  account: Account;
  onClose: () => void;
}) {
  const { updateAccount } = useFinanceMutations();
  const [name, setName] = useState(account.name);
  const [error, setError] = useState<string | null>(null);

  return (
    <ConfirmDialog
      open
      title="Renomear a conta"
      confirmLabel="Salvar"
      pending={updateAccount.isPending}
      onClose={onClose}
      onConfirm={() =>
        name.trim() === ''
          ? setError('Informe o nome da conta.')
          : updateAccount.mutate(
              { id: account.id, request: { name: name.trim() } },
              { onSuccess: onClose, onError: (e) => setError(errorText(e)) },
            )
      }
    >
      <Field id="renomear-nome" label="Nome" error={error ?? undefined}>
        {(props) => (
          <input
            {...props}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}

function ArchiveDialog({
  account,
  onClose,
}: {
  account: Account;
  onClose: () => void;
}) {
  const { updateAccount } = useFinanceMutations();
  const [error, setError] = useState<string | null>(null);
  const archiving = account.status === 'ACTIVE';

  return (
    <ConfirmDialog
      open
      title={archiving ? 'Arquivar a conta?' : 'Reativar a conta?'}
      confirmLabel={archiving ? 'Arquivar' : 'Reativar'}
      pending={updateAccount.isPending}
      onClose={onClose}
      onConfirm={() =>
        updateAccount.mutate(
          { id: account.id, request: { archived: archiving } },
          { onSuccess: onClose, onError: (e) => setError(errorText(e)) },
        )
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        {archiving
          ? `"${account.name}" deixa de aparecer para novos lançamentos. O histórico continua; nada é apagado.`
          : `"${account.name}" volta a aceitar lançamentos.`}
      </p>
    </ConfirmDialog>
  );
}

function OpeningBalanceDialog({
  account,
  onClose,
}: {
  account: Account;
  onClose: () => void;
}) {
  const { requestOpeningBalance } = useFinanceMutations();
  const [form, setForm] = useState({
    ...emptyEntryForm(),
    accountId: account.id,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [summary, setSummary] = useState<string | null>(null);
  const set = (key: 'amount' | 'occurredOn' | 'description', value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  function confirm() {
    setSummary(null);
    const found = validateEntry(form, { needsCategory: false });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    requestOpeningBalance.mutate(toOpeningBalanceRequest(form), {
      onSuccess: onClose,
      onError: (error) => {
        if (!(error instanceof ApiError)) return setSummary(errorText(error));
        const described = describeApiError(error);
        setErrors(described.fields);
        setSummary(described.summary);
      },
    });
  }

  return (
    <ConfirmDialog
      open
      title={`Saldo inicial de "${account.name}"`}
      confirmLabel="Pedir à sede"
      pending={requestOpeningBalance.isPending}
      onClose={onClose}
      onConfirm={confirm}
    >
      <Notice>
        O saldo inicial é o dinheiro que a conta já tinha antes do sistema. Ele
        só passa a valer depois que a sede aprovar.
      </Notice>
      {summary && <ErrorAlert>{summary}</ErrorAlert>}
      <MoneyField
        id="saldo-valor"
        value={form.amount}
        error={errors['amountCents']}
        onChange={(v) => set('amount', v)}
      />
      <Field id="saldo-data" label="Data" error={errors['occurredOn']}>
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
    </ConfirmDialog>
  );
}

// ---- Categorias --------------------------------------------------------------------------------------------------

function CategoriesCard({ user }: { user: CurrentUser }) {
  const [showArchived, setShowArchived] = useState(false);
  const categories = useCategories(showArchived);
  const { createDefaultCategories, updateCategory } = useFinanceMutations();
  // Categorias valem para a igreja toda: gerir exige lançar na igreja toda (a API recusa o resto com 403).
  const canManage = hasPermission(user, 'finance:write');
  const [archiving, setArchiving] = useState<Category | null>(null);
  const [error, setError] = useState<string | null>(null);

  const groups: [string, Category[]][] = [
    ['Entradas', (categories.data ?? []).filter((c) => c.direction === 'IN')],
    ['Saídas', (categories.data ?? []).filter((c) => c.direction === 'OUT')],
  ];

  return (
    <section aria-labelledby="categorias" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="categorias" className="text-lg font-semibold">
          Categorias
        </h2>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="size-4"
          />
          Mostrar arquivadas
        </label>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorAlert>{error}</ErrorAlert>
        </div>
      )}

      {categories.isPending ? (
        <p role="status" className="mt-3 text-sm text-muted">
          Carregando…
        </p>
      ) : categories.isError ? (
        <div className="mt-3">
          <ErrorAlert>{errorText(categories.error)}</ErrorAlert>
        </div>
      ) : categories.data.length === 0 ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-soft-ink">Nenhuma categoria ainda.</p>
          {canManage && (
            <button
              type="button"
              className={primaryButtonClass}
              disabled={createDefaultCategories.isPending}
              onClick={() =>
                createDefaultCategories.mutate(undefined, {
                  onError: (e) => setError(errorText(e)),
                })
              }
            >
              Criar as categorias padrão
            </button>
          )}
        </div>
      ) : (
        <div className="mt-3 grid gap-5 sm:grid-cols-2">
          {groups.map(([label, items]) => (
            <div key={label}>
              <h3 className="text-sm font-semibold text-soft-ink">{label}</h3>
              <ul className="mt-1 divide-y divide-hairline">
                {items.map((category) => (
                  <li
                    key={category.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <span>
                      {category.name}{' '}
                      {category.status === 'ARCHIVED' && (
                        <Badge>Arquivada</Badge>
                      )}
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        className={smallButtonClass}
                        onClick={() =>
                          category.status === 'ACTIVE'
                            ? setArchiving(category)
                            : updateCategory.mutate(
                                {
                                  id: category.id,
                                  request: { archived: false },
                                },
                                { onError: (e) => setError(errorText(e)) },
                              )
                        }
                      >
                        {category.status === 'ACTIVE' ? 'Arquivar' : 'Reativar'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {canManage && <NewCategoryForm />}

      {archiving && (
        <ConfirmDialog
          open
          title="Arquivar a categoria?"
          confirmLabel="Arquivar"
          pending={updateCategory.isPending}
          onClose={() => setArchiving(null)}
          onConfirm={() =>
            updateCategory.mutate(
              { id: archiving.id, request: { archived: true } },
              {
                onSuccess: () => setArchiving(null),
                onError: (e) => {
                  setArchiving(null);
                  setError(errorText(e));
                },
              },
            )
          }
        >
          <p>
            "{archiving.name}" deixa de aparecer em novos lançamentos. Os
            lançamentos antigos continuam com ela.
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function NewCategoryForm() {
  const { createCategory } = useFinanceMutations();
  const [name, setName] = useState('');
  const [direction, setDirection] = useState<Category['direction']>('IN');
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim() === '') return setError('Informe o nome da categoria.');
    setError(null);
    createCategory.mutate(
      { name: name.trim(), direction },
      {
        onSuccess: () => setName(''),
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-3 border-t border-hairline pt-4"
    >
      <h3 className="font-semibold">Nova categoria</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="categoria-nome" label="Nome" error={error ?? undefined}>
          {(props) => (
            <input
              {...props}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Oferta de missões"
              className={fieldClass}
            />
          )}
        </Field>
        <Field id="categoria-sentido" label="É de">
          {(props) => (
            <select
              {...props}
              value={direction}
              onChange={(e) =>
                setDirection(e.target.value as Category['direction'])
              }
              className={fieldClass}
            >
              <option value="IN">Entrada</option>
              <option value="OUT">Saída</option>
            </select>
          )}
        </Field>
      </div>
      <button
        type="submit"
        disabled={createCategory.isPending}
        className={primaryButtonClass}
      >
        {createCategory.isPending ? 'Criando…' : 'Criar categoria'}
      </button>
    </form>
  );
}
