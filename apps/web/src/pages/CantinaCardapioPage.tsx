import type { CanteenCategoryView, ProductView } from '@igreja/contracts';
import { useMutation } from '@tanstack/react-query';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ApiError } from '../auth/http';
import { CanteenHeader } from '../canteen/CanteenHeader';
import { ProductPhoto } from '../canteen/ProductPhoto';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useCategories,
  useProducts,
} from '../canteen/queries';
import { BottomSheet } from '../ui/BottomSheet';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney, parseMoney, maskMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import { PhotoEditor } from '../users/PhotoEditor';
import { cropToSquare, type PhotoCrop } from '../users/photo';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/**
 * CAN-04 e ADR 0033: o cardápio da congregação, com as abas Produtos e Categorias. No celular, uma coluna de cartões;
 * editar abre no próprio cartão, com a categoria e a foto do produto.
 */
export function CantinaCardapioPage() {
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const [tab, setTab] = useState<'products' | 'categories'>('products');

  return (
    <div className="space-y-5">
      <CanteenHeader title="Cardápio" choice={choice} />
      {congregationId && (
        <>
          <div role="tablist" aria-label="Cardápio" className="flex gap-1">
            {(
              [
                ['products', 'Produtos'],
                ['categories', 'Categorias'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className="min-h-11 border-b-3 px-3 font-bold text-muted transition-colors aria-selected:border-gold aria-selected:text-ink [&:not([aria-selected=true])]:border-transparent"
              >
                {label}
              </button>
            ))}
          </div>
          {tab === 'products' ? (
            <Products congregationId={congregationId} />
          ) : (
            <Categories congregationId={congregationId} />
          )}
        </>
      )}
    </div>
  );
}

function Products({ congregationId }: { congregationId: string }) {
  const products = useProducts(congregationId);
  const categories = useCategories(congregationId);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const categoryName = new Map(
    (categories.data ?? []).map((c) => [c.id, c.name] as const),
  );

  return (
    <>
      {done && <Notice>{done}</Notice>}
      {!adding && (
        <button
          type="button"
          className={`${primaryButtonClass} w-full sm:w-auto`}
          onClick={() => setAdding(true)}
        >
          Novo produto
        </button>
      )}
      {adding && (
        <div className={cardClass}>
          <ProductForm
            title="Novo produto"
            initial={null}
            categories={categories.data ?? []}
            onCancel={() => setAdding(false)}
            onSaved={(product) => {
              setDone(
                `${product.name} entrou no cardápio. Para pôr a foto, toque em Editar.`,
              );
              setAdding(false);
            }}
            congregationId={congregationId}
          />
        </div>
      )}

      {products.isPending ? (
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
                <div className="space-y-4">
                  <PhotoField product={p} />
                  <ProductForm
                    title={`Editar ${p.name}`}
                    initial={p}
                    categories={categories.data ?? []}
                    congregationId={p.congregationId}
                    onCancel={() => setEditing(null)}
                    onSaved={(saved) => {
                      setDone(`${saved.name} atualizado.`);
                      setEditing(null);
                    }}
                  />
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <ProductPhoto
                    product={p}
                    className="size-14 rounded-[13px] text-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{p.name}</p>
                    <p className="text-lg font-extrabold tabular-nums">
                      {formatMoney(p.priceCents)}
                    </p>
                    <p className="text-sm text-soft-ink">
                      {p.categoryId
                        ? (categoryName.get(p.categoryId) ?? 'Categoria')
                        : 'Sem categoria'}
                    </p>
                    {!p.active && <Badge>Fora do cardápio</Badge>}
                  </div>
                  <button
                    type="button"
                    className={smallButtonClass}
                    onClick={() => setEditing(p.id)}
                    aria-label={`Editar ${p.name}`}
                  >
                    Editar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** A foto do produto: escolher (galeria ou câmera no celular), enquadrar num quadrado e enviar; ou tirar. */
function PhotoField({ product }: { product: ProductView }) {
  const { changeProductPhoto, removeProductPhoto } = useCanteenMutations();
  const [editing, setEditing] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const failed = (e: unknown) =>
    setError(
      e instanceof ApiError
        ? e.message
        : 'Não foi possível usar esta foto. Tente outra.',
    );
  const crop = useMutation({
    mutationFn: async ({ file, area }: { file: File; area: PhotoCrop }) =>
      changeProductPhoto.mutateAsync({
        id: product.id,
        photo: await cropToSquare(file, area),
      }),
    onSuccess: () => setEditing(null),
    onError: failed,
  });
  const busy = crop.isPending || removeProductPhoto.isPending;

  function chosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Limpa: escolher o MESMO arquivo de novo (depois de um erro) precisa disparar outra vez.
    event.target.value = '';
    if (!file) return;
    setError(null);
    setEditing(file);
  }

  return (
    <section
      aria-label={`Foto de ${product.name}`}
      className="flex items-center gap-3"
    >
      <ProductPhoto
        product={product}
        className="size-24 rounded-[18px] text-3xl"
      />
      <div className="flex flex-col gap-2">
        {/* O rótulo faz o papel do botão: abre o seletor (no celular, galeria ou câmera). */}
        <label
          className={`${secondaryButtonClass} cursor-pointer has-[:disabled]:opacity-45 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-gold-ink`}
        >
          {product.photoId ? 'Trocar a foto' : 'Escolher foto'}
          <input
            type="file"
            accept="image/*"
            onChange={chosen}
            disabled={busy}
            className="sr-only"
          />
        </label>
        {product.photoId && (
          <button
            type="button"
            className={smallButtonClass}
            disabled={busy}
            onClick={() => {
              setError(null);
              removeProductPhoto.mutate(product.id, { onError: failed });
            }}
          >
            Remover a foto
          </button>
        )}
        {error && !editing && <Notice tone="danger">{error}</Notice>}
      </div>
      {editing && (
        <BottomSheet title="Ajustar a foto" onClose={() => setEditing(null)}>
          <PhotoEditor
            key={editing.name + editing.lastModified}
            file={editing}
            shape="square"
            busy={crop.isPending}
            onSave={(area) => {
              setError(null);
              crop.mutate({ file: editing, area });
            }}
            onCancel={() => setEditing(null)}
          />
          {error && <Notice tone="danger">{error}</Notice>}
        </BottomSheet>
      )}
    </section>
  );
}

function ProductForm({
  title,
  initial,
  categories,
  congregationId,
  onCancel,
  onSaved,
}: {
  title: string;
  initial: ProductView | null;
  categories: CanteenCategoryView[];
  congregationId: string;
  onCancel: () => void;
  onSaved: (product: ProductView) => void;
}) {
  const { createProduct, updateProduct } = useCanteenMutations();
  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(
    initial ? maskMoney(String(initial.priceCents)) : '',
  );
  const [active, setActive] = useState(initial?.active ?? true);
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const pending = createProduct.isPending || updateProduct.isPending;
  const prefix = initial ? `produto-${initial.id}` : 'produto-novo';

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const cents = parseMoney(price);
    if (name.trim().length < 2) found['name'] = 'Informe o nome.';
    if (cents === null) found['priceCents'] = 'Informe o preço (ex.: 7,00).';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    try {
      // O cadastro não leva a categoria: o produto nasce e já recebe a categoria escolhida, numa segunda chamada.
      const base = initial
        ? initial
        : await createProduct.mutateAsync({
            congregationId,
            name: name.trim(),
            priceCents: cents!,
          });
      const changesCategory = (base.categoryId ?? '') !== categoryId;
      const saved =
        initial || changesCategory
          ? await updateProduct.mutateAsync({
              id: base.id,
              request: {
                name: name.trim(),
                priceCents: cents!,
                active,
                categoryId: categoryId || null,
              },
            })
          : base;
      onSaved(saved);
    } catch (e) {
      setErrors({ form: errorText(e) });
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      noValidate
      aria-label={title}
      className="space-y-4"
    >
      {!initial && <h2 className="text-lg font-extrabold">{title}</h2>}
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
        hint="Digite só os números: 700 vira 7,00."
        error={errors['priceCents']}
      >
        {(props) => (
          <input
            {...props}
            inputMode="numeric"
            placeholder="0,00"
            autoComplete="off"
            value={price}
            onChange={(e) => setPrice(maskMoney(e.target.value))}
            className={fieldClass}
          />
        )}
      </Field>
      <Field
        id={`${prefix}-categoria`}
        label="Categoria"
        hint={
          categories.length === 0
            ? 'Crie categorias na aba Categorias para filtrar o Vender.'
            : undefined
        }
      >
        {(props) => (
          <select
            {...props}
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={fieldClass}
          >
            <option value="">Sem categoria</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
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

/** As categorias (ADR 0033): criar, renomear, mudar a ordem das abas do Vender (↑ ↓) e apagar as vazias. */
function Categories({ congregationId }: { congregationId: string }) {
  const categories = useCategories(congregationId);
  const { createCategory, updateCategory, deleteCategory } =
    useCanteenMutations();
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const list = categories.data ?? [];
  const busy =
    createCategory.isPending ||
    updateCategory.isPending ||
    deleteCategory.isPending;
  const failed = (e: unknown) => {
    setDone(null);
    setError(errorText(e));
  };

  function add(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError('Informe o nome da categoria.');
    setError(null);
    createCategory.mutate(
      { congregationId, name: name.trim() },
      {
        onSuccess: (c) => {
          setName('');
          setDone(`Categoria ${c.name} criada.`);
        },
        onError: failed,
      },
    );
  }

  /** Troca de lugar com a vizinha e renumera todas, para não sobrar empate de posição. */
  async function move(index: number, delta: -1 | 1) {
    const order = [...list];
    const [moved] = order.splice(index, 1);
    order.splice(index + delta, 0, moved!);
    setError(null);
    try {
      for (const [position, c] of order.entries()) {
        if (c.position !== position) {
          await updateCategory.mutateAsync({
            id: c.id,
            request: { name: c.name, position },
          });
        }
      }
    } catch (e) {
      failed(e);
    }
  }

  return (
    <section aria-label="Categorias" className="space-y-4">
      <p className="text-sm text-soft-ink">
        Cada categoria vira uma aba no Vender, nesta ordem.
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
      {done && <Notice>{done}</Notice>}
      <form onSubmit={add} noValidate className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field id="categoria-nova" label="Nova categoria">
            {(props) => (
              <input
                {...props}
                type="text"
                maxLength={60}
                autoComplete="off"
                placeholder="Ex.: Bebidas"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
        </div>
        <button type="submit" className={primaryButtonClass} disabled={busy}>
          Criar
        </button>
      </form>
      {categories.isPending ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : list.length === 0 ? (
        <p className="text-sm text-soft-ink">Nenhuma categoria ainda.</p>
      ) : (
        <ul aria-label="Categorias do cardápio" className="space-y-2">
          {list.map((c, index) => (
            <li key={c.id} className={`${cardClass} p-3`}>
              {renaming?.id === c.id ? (
                <form
                  noValidate
                  className="flex items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateCategory.mutate(
                      {
                        id: c.id,
                        request: {
                          name: renaming.name.trim(),
                          position: c.position,
                        },
                      },
                      {
                        onSuccess: () => {
                          setRenaming(null);
                          setDone('Categoria renomeada.');
                        },
                        onError: failed,
                      },
                    );
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <Field id={`categoria-${c.id}`} label="Nome">
                      {(props) => (
                        <input
                          {...props}
                          type="text"
                          maxLength={60}
                          value={renaming.name}
                          onChange={(e) =>
                            setRenaming({ id: c.id, name: e.target.value })
                          }
                          className={fieldClass}
                        />
                      )}
                    </Field>
                  </div>
                  <button
                    type="submit"
                    className={primaryButtonClass}
                    disabled={busy}
                  >
                    Salvar
                  </button>
                </form>
              ) : (
                // No celular, o nome numa linha e os botões na de baixo: quatro botões ao lado espremeriam o nome.
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 basis-full">
                    <p className="font-bold">{c.name}</p>
                    <p className="text-sm text-soft-ink">
                      {c.productCount}{' '}
                      {c.productCount === 1 ? 'produto' : 'produtos'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`${smallButtonClass} w-11`}
                    disabled={busy || index === 0}
                    onClick={() => void move(index, -1)}
                    aria-label={`Subir ${c.name}`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={`${smallButtonClass} w-11`}
                    disabled={busy || index === list.length - 1}
                    onClick={() => void move(index, 1)}
                    aria-label={`Descer ${c.name}`}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={smallButtonClass}
                    disabled={busy}
                    onClick={() => setRenaming({ id: c.id, name: c.name })}
                    aria-label={`Renomear ${c.name}`}
                  >
                    Renomear
                  </button>
                  <button
                    type="button"
                    className={smallButtonClass}
                    disabled={busy}
                    aria-label={`Apagar ${c.name}`}
                    onClick={() => {
                      setError(null);
                      deleteCategory.mutate(c.id, {
                        onSuccess: () =>
                          setDone(`Categoria ${c.name} apagada.`),
                        onError: failed,
                      });
                    }}
                  >
                    Apagar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
