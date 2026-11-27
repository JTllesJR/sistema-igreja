import type { CanteenBuyerInput } from '@igreja/contracts';
import { useState } from 'react';
import { BottomSheet } from '../ui/BottomSheet';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Badge } from '../ui/Notice';
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';
import { tintClass, tintFor } from '../ui/tint';
import { initials } from '../users/logic';
import { formatPhone } from './logic';
import { useBuyerSearch } from './queries';

/**
 * Escolher quem compra (ADR 0033): uma busca só, com membros e clientes da Cantina. Sem resultado, usa o nome digitado,
 * salvando (ou não) como cliente da Cantina. `onQuickSale` mostra o atalho "Sem nome, receber agora" (a venda rápida).
 */
export function BuyerPicker({
  congregationId,
  title = 'Quem está comprando?',
  busy,
  onPick,
  onQuickSale,
  onClose,
}: {
  congregationId: string;
  title?: string;
  busy: boolean;
  onPick: (buyer: CanteenBuyerInput, name: string) => void;
  onQuickSale?: () => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [save, setSave] = useState(true);
  const [phone, setPhone] = useState('');
  const term = search.trim();
  const results = useBuyerSearch(congregationId, term);
  const found = results.data ?? [];

  return (
    <BottomSheet title={title} onClose={onClose}>
      <div className="grid gap-4">
        <label className="flex min-h-12 items-center gap-2 rounded-full bg-track px-4 text-soft-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-gold-ink">
          <Icon name="search" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nome de quem compra"
            aria-label="Nome de quem compra"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
          />
        </label>

        {term.length >= 2 && found.length > 0 && (
          <ul aria-label="Encontrados" className="grid gap-1">
            {found.map((b) => (
              <li key={`${b.kind}-${b.id}`}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPick({ kind: b.kind, id: b.id }, b.name)}
                  className="grid min-h-14 w-full grid-cols-[44px_1fr_auto] items-center gap-3 rounded-[14px] p-2 text-left active:bg-track"
                >
                  <span
                    aria-hidden="true"
                    className={`grid size-11 place-items-center rounded-full font-extrabold ${tintClass(tintFor(b.name))}`}
                  >
                    {initials(b.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-extrabold">
                      {b.name}
                    </span>
                    {b.phone && (
                      <span className="text-[13px] text-soft-ink">
                        {formatPhone(b.phone)}
                      </span>
                    )}
                  </span>
                  <Badge tone={b.kind === 'member' ? 'info' : 'neutral'}>
                    {b.kind === 'member' ? 'Membro' : 'Cliente'}
                  </Badge>
                </button>
              </li>
            ))}
          </ul>
        )}

        {term.length >= 2 && !results.isPending && (
          // Não achou (ou não é ninguém da lista): o nome digitado, salvo como cliente da Cantina ou só neste pedido.
          <div className="grid gap-3 rounded-[18px] bg-track/60 p-3">
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="size-5"
                checked={save}
                onChange={(e) => setSave(e.target.checked)}
              />
              Salvar como cliente da Cantina
            </label>
            {save && (
              <Field id="comprador-telefone" label="Telefone (opcional)">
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
            )}
            <button
              type="button"
              className={primaryButtonClass}
              disabled={busy}
              onClick={() =>
                onPick(
                  {
                    kind: 'name',
                    name: term,
                    save,
                    phone: save ? phone.trim() || null : null,
                  },
                  term,
                )
              }
            >
              Usar o nome “{term}”
            </button>
          </div>
        )}

        {onQuickSale && (
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={busy}
            onClick={onQuickSale}
          >
            Sem nome, receber agora
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
