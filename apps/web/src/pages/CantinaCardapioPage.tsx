import type { ProductView } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/http';
import { CanteenHeader } from '../canteen/CanteenHeader';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useProducts,
} from '../canteen/queries';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney, parseMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** CAN-04: o cardápio da congregação. No celular, uma coluna de cartões; editar abre no próprio cartão. */
export function CantinaCardapioPage() {
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const products = useProducts(congregationId);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <CanteenHeader title="Cardápio" choice={choice} />
      {done && <Notice>{done}</Notice>}
      {congregationId && !adding && (
        <button
          type="button"
          className={`${primaryButtonClass} w-full sm:w-auto`}
          onClick={() => setAdding(true)}
        >
          Novo produto
        </button>
      )}
      {congregationId && adding && (
        <ProductForm
          title="Novo produto"
          initial={null}
          onCancel={() => setAdding(false)}
          onSaved={(name) => {
            setDone(`${name} entrou no cardápio.`);
            setAdding(false);
          }}
          congregationId={congregationId}
        />
      )}

      {products.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : products.isError ? (
        <ErrorAlert>{errorText(products.error)}</ErrorAlert>
      ) : (products.data ?? []).length === 0 ? (
        <p className="text-sm text-soft-ink">Nenhum produto ainda.</p>
      ) : (
        <ul aria-label="Produtos do cardápio" className="space-y-3">
          {(products.data ?? []).map((p) => (
            <li key={p.id} className={cardClass}>
              {editing === p.id ? (
                <ProductForm
                  title={`Editar ${p.name}`}
                  initial={p}
                  congregationId={p.congregationId}
                  onCancel={() => setEditing(null)}
                  onSaved={(name) => {
                    setDone(`${name} atualizado.`);
                    setEditing(null);
                  }}
                />
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{p.name}</p>
                    <p className="text-lg font-semibold tabular-nums">
                      {formatMoney(p.priceCents)}
                    </p>
                    {!p.active && <Badge>Fora do cardápio</Badge>}
                  </div>
                  <button
                    type="button"
                    className={smallButtonClass}
                    onClick={() => setEditing(p.id)}
                  >
                    Editar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProductForm({
  title,
  initial,
  congregationId,
  onCancel,
  onSaved,
}: {
  title: string;
  initial: ProductView | null;
  congregationId: string;
  onCancel: () => void;
  onSaved: (name: string) => void;
}) {
  const { createProduct, updateProduct } = useCanteenMutations();
  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(
    initial ? formatMoney(initial.priceCents) : '',
  );
  const [active, setActive] = useState(initial?.active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const pending = createProduct.isPending || updateProduct.isPending;
  const prefix = initial ? `produto-${initial.id}` : 'produto-novo';

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const cents = parseMoney(price);
    if (name.trim().length < 2) found['name'] = 'Informe o nome.';
    if (cents === null) found['priceCents'] = 'Informe o preço (ex.: 7,00).';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const options = {
      onSuccess: () => onSaved(name.trim()),
      onError: (e: unknown) => setErrors({ form: errorText(e) }),
    };
    if (initial) {
      updateProduct.mutate(
        {
          id: initial.id,
          request: { name: name.trim(), priceCents: cents!, active },
        },
        options,
      );
    } else {
      createProduct.mutate(
        { congregationId, name: name.trim(), priceCents: cents! },
        options,
      );
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label={title} className="space-y-4">
      {!initial && <h2 className="text-lg font-semibold">{title}</h2>}
      {errors['form'] && <ErrorAlert>{errors['form']}</ErrorAlert>}
      <Field id={`${prefix}-nome`} label="Nome" error={errors['name']}>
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
        id={`${prefix}-preco`}
        label="Preço (R$)"
        hint="Ex.: 7,00"
        error={errors['priceCents']}
      >
        {(props) => (
          <input
            {...props}
            inputMode="decimal"
            autoComplete="off"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      {initial && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          À venda (desmarque para tirar do caixa)
        </label>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" className={primaryButtonClass} disabled={pending}>
          Salvar
        </button>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={onCancel}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
