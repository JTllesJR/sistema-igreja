import type { CanteenCustomerView } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/http';
import { CanteenHeader } from '../canteen/CanteenHeader';
import { formatPhone } from '../canteen/logic';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useCustomers,
} from '../canteen/queries';
import { BottomSheet } from '../ui/BottomSheet';
import { ErrorAlert, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Notice } from '../ui/Notice';
import {
  dangerOutlineButtonClass,
  fieldClass,
  primaryButtonClass,
} from '../ui/styles';
import { tintClass, tintFor } from '../ui/tint';
import { initials } from '../users/logic';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/**
 * Clientes da Cantina (ADR 0033): quem compra e não é membro. Só o nome é obrigatório; o telefone diferencia homônimos.
 * Membros não aparecem aqui: eles já estão na busca do pedido.
 */
export function CantinaClientesPage() {
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const [search, setSearch] = useState('');
  const customers = useCustomers(congregationId, search.trim());
  // `null` = folha fechada; `'new'` = cadastrar; um cliente = editar.
  const [editing, setEditing] = useState<CanteenCustomerView | 'new' | null>(
    null,
  );
  const [done, setDone] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <CanteenHeader title="Clientes" choice={choice} />
      <p className="text-sm text-soft-ink">
        Para quem compra e não é membro. Membros já aparecem na busca do pedido.
      </p>
      {done && <Notice>{done}</Notice>}
      {congregationId && (
        <>
          <label className="flex min-h-12 items-center gap-2 rounded-full bg-track px-4 text-soft-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-gold-ink">
            <Icon name="search" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente"
              aria-label="Buscar cliente"
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
            />
          </label>
          <button
            type="button"
            className={`${primaryButtonClass} w-full sm:w-auto`}
            onClick={() => {
              setDone(null);
              setEditing('new');
            }}
          >
            Novo cliente
          </button>
          {customers.isPending ? (
            <p role="status" className="text-sm text-muted">
              Carregando…
            </p>
          ) : customers.isError ? (
            <ErrorAlert>{errorText(customers.error)}</ErrorAlert>
          ) : (customers.data ?? []).length === 0 ? (
            <p className="text-sm text-soft-ink">
              {search.trim()
                ? `Nenhum cliente com “${search.trim()}”.`
                : 'Nenhum cliente ainda.'}
            </p>
          ) : (
            <ul aria-label="Clientes da Cantina" className="grid gap-2">
              {(customers.data ?? []).map((c, index) => (
                <li
                  key={c.id}
                  style={{ '--i': index } as React.CSSProperties}
                  className="motion-safe:animate-rise"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDone(null);
                      setEditing(c);
                    }}
                    className="grid min-h-16 w-full grid-cols-[48px_1fr] items-center gap-3 rounded-[18px] bg-surface p-3 text-left"
                  >
                    <span
                      aria-hidden="true"
                      className={`grid size-12 place-items-center rounded-full text-[17px] font-extrabold ${tintClass(tintFor(c.name))}`}
                    >
                      {initials(c.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-base font-extrabold">
                        {c.name}
                      </span>
                      <span className="text-[13px] text-soft-ink">
                        {c.phone ? formatPhone(c.phone) : 'Sem telefone'}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {editing && (
            <CustomerSheet
              congregationId={congregationId}
              customer={editing === 'new' ? null : editing}
              onClose={() => setEditing(null)}
              onDone={(message) => {
                setEditing(null);
                setDone(message);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

function CustomerSheet({
  congregationId,
  customer,
  onClose,
  onDone,
}: {
  congregationId: string;
  customer: CanteenCustomerView | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { createCustomer, updateCustomer, deleteCustomer } =
    useCanteenMutations();
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(
    customer?.phone ? formatPhone(customer.phone) : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const busy =
    createCustomer.isPending ||
    updateCustomer.isPending ||
    deleteCustomer.isPending;
  const failed = (e: unknown) => setError(errorText(e));

  function save(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError('Informe o nome.');
    setError(null);
    const request = { name: name.trim(), phone: phone.trim() || null };
    if (customer) {
      updateCustomer.mutate(
        { id: customer.id, request },
        {
          onSuccess: (c) => onDone(`${c.name} atualizado.`),
          onError: failed,
        },
      );
    } else {
      createCustomer.mutate(
        { congregationId, ...request },
        { onSuccess: (c) => onDone(`${c.name} cadastrado.`), onError: failed },
      );
    }
  }

  return (
    <BottomSheet
      title={customer ? 'Editar cliente' : 'Novo cliente'}
      onClose={onClose}
    >
      <form onSubmit={save} noValidate className="grid gap-4">
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <Field id="cliente-nome" label="Nome">
          {(props) => (
            <input
              {...props}
              type="text"
              maxLength={60}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <Field
          id="cliente-telefone"
          label="Telefone (opcional)"
          hint="Com DDD. Ajuda a diferenciar quem tem o mesmo nome."
        >
          {(props) => (
            <input
              {...props}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <button type="submit" className={primaryButtonClass} disabled={busy}>
          Salvar
        </button>
        {customer &&
          (confirming ? (
            <div className="grid gap-2 rounded-[14px] bg-alert-tint p-3 text-alert-ink">
              <p className="text-sm font-semibold">
                Apagar {customer.name}? Não dá para desfazer.
              </p>
              <button
                type="button"
                className={dangerOutlineButtonClass}
                disabled={busy}
                onClick={() =>
                  deleteCustomer.mutate(customer.id, {
                    onSuccess: () => onDone(`${customer.name} apagado.`),
                    onError: failed,
                  })
                }
              >
                Sim, apagar
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={dangerOutlineButtonClass}
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              Apagar cliente
            </button>
          ))}
      </form>
    </BottomSheet>
  );
}
