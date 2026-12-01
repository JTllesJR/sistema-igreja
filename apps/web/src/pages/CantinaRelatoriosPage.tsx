import { useState, type ReactNode } from 'react';
import { ApiError } from '../auth/http';
import { CanteenHeader } from '../canteen/CanteenHeader';
import {
  METHOD_LABELS,
  barShares,
  strongestDay,
  daysBetween,
  formatAmount,
  monthToDate,
} from '../canteen/logic';
import {
  useCanteenCongregation,
  useDebtors,
  useSalesReport,
  useStock,
} from '../canteen/queries';
import { today } from '../finance/logic';
import { brDate } from '../sunday-school/logic';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney } from '../ui/money';
import { cardClass, fieldClass, secondaryButtonClass } from '../ui/styles';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível carregar o relatório.';

const METHODS = ['CASH', 'PIX', 'CARD', 'CREDIT'] as const;
const tableClass = 'mt-2 w-full border-collapse text-sm';
const cellClass = 'border-b border-hairline py-1.5 pr-2 text-left';
const numberClass = `${cellClass} text-right tabular-nums`;

/*
 * Gráficos de barras em CSS (desenho de 2026-11-26): só para bater o olho. São `aria-hidden`; o número exato, para leitor
 * de tela e impressão, continua na tabela logo abaixo. Cor sempre acompanhada do texto.
 */
const chartClass =
  'mt-3 motion-safe:animate-rise print:[print-color-adjust:exact]';
const METHOD_COLORS = {
  CASH: 'bg-mint-ink',
  PIX: 'bg-sky-ink',
  CARD: 'bg-lilac-ink',
  CREDIT: 'bg-peach-ink',
} as const;
const shortDate = (iso: string) => brDate(iso).slice(0, 5);

/** Os produtos que mais vendem (por valor), em barras deitadas. */
function ProductBars({
  products,
}: {
  products: readonly {
    productId: string;
    name: string;
    quantity: number;
    totalCents: number;
  }[];
}) {
  const top = [...products]
    .sort((a, b) => b.totalCents - a.totalCents)
    .slice(0, 10);
  const shares = barShares(top.map((p) => p.totalCents));
  return (
    <ul aria-hidden="true" className={`${chartClass} grid gap-2`}>
      {top.map((p, i) => (
        <li key={p.productId}>
          <span className="flex justify-between gap-2 text-sm">
            <span className="min-w-0 truncate font-bold">{p.name}</span>
            <span className="shrink-0 tabular-nums">
              {p.quantity}× · <b>{formatMoney(p.totalCents)}</b>
            </span>
          </span>
          <span className="mt-1 block h-3 rounded-full bg-track">
            <span
              className="block h-3 rounded-full bg-gold"
              style={{ width: `${Math.max(shares[i] ?? 0, 2)}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Uma coluna por dia com venda; o dia mais forte em dourado, com a frase escrita. */
function DayColumns({
  days,
}: {
  days: readonly { date: string; count: number; totalCents: number }[];
}) {
  const best = strongestDay(days);
  const shares = barShares(days.map((d) => d.totalCents));
  // Com muitos dias, só alguns levam rótulo (o valor de cada um fica na tabela).
  const every = Math.ceil(days.length / 8);
  return (
    <div className={chartClass}>
      {best && (
        <p className="text-sm">
          Dia mais forte: <b>{shortDate(best.date)}</b>,{' '}
          <b className="tabular-nums">{formatMoney(best.totalCents)}</b> em{' '}
          {best.count} {best.count === 1 ? 'venda' : 'vendas'}.
        </p>
      )}
      <div
        aria-hidden="true"
        className="mt-3 flex h-36 items-end gap-1 border-b border-hairline"
      >
        {days.map((d, i) => (
          <span
            key={d.date}
            className="flex h-full max-w-12 min-w-0 flex-1 flex-col justify-end"
          >
            <span
              className={`block rounded-t-md ${d === best ? 'bg-gold' : 'bg-sky-ink/70'}`}
              style={{ height: `${Math.max(shares[i] ?? 0, 3)}%` }}
            />
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1 flex gap-1">
        {days.map((d, i) => (
          <span
            key={d.date}
            className="max-w-12 min-w-0 flex-1 text-center text-[11px] text-soft-ink"
          >
            {i % every === 0 ? shortDate(d.date) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

/** As formas de pagamento numa barra só, com a legenda escrita (nome, valor e %). */
function MethodBar({
  byMethod,
  total,
}: {
  byMethod: Partial<Record<(typeof METHODS)[number], { totalCents: number }>>;
  total: number;
}) {
  if (total === 0) return null;
  const parts = METHODS.map((m) => ({
    m,
    cents: byMethod[m]?.totalCents ?? 0,
  })).filter((p) => p.cents > 0);
  return (
    <div aria-hidden="true" className={chartClass}>
      <div className="flex h-4 overflow-hidden rounded-full bg-track">
        {parts.map((p) => (
          <span
            key={p.m}
            className={METHOD_COLORS[p.m]}
            style={{ width: `${(p.cents / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {parts.map((p) => (
          <li key={p.m} className="flex items-center gap-1.5">
            <span className={`size-3 rounded-full ${METHOD_COLORS[p.m]}`} />
            {METHOD_LABELS[p.m]}{' '}
            <b className="tabular-nums">{formatMoney(p.cents)}</b>
            <span className="text-soft-ink">
              ({Math.round((p.cents / total) * 100)}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`${cardClass} break-inside-avoid print:border-0 print:p-0`}
    >
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Relatórios da Cantina (ADR 0027, item 7), para imprimir: vendas por forma, por dia e por produto (com o horário de
 * mais venda), quem deve e o estoque. As tabelas cabem no celular e saem limpas na impressão.
 */
export function CantinaRelatoriosPage() {
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const date = today();
  const [period, setPeriod] = useState(() => monthToDate(date));
  const report = useSalesReport(
    congregationId ? { congregationId, ...period } : null,
  );
  const debtors = useDebtors(congregationId);
  const stock = useStock(congregationId);
  const total = METHODS.reduce(
    (sum, m) => sum + (report.data?.byMethod[m]?.totalCents ?? 0),
    0,
  );

  return (
    <div className="space-y-5">
      <CanteenHeader title="Relatórios da Cantina" choice={choice} />
      <p className="hidden text-sm print:block">
        {choice.selected?.name} · de {brDate(period.from)} a {brDate(period.to)}
      </p>
      <div className="grid grid-cols-2 gap-3 print:hidden">
        <Field id="relatorio-de" label="De">
          {(props) => (
            <input
              {...props}
              type="date"
              value={period.from}
              max={period.to}
              onChange={(e) =>
                e.target.value &&
                setPeriod((p) => ({ ...p, from: e.target.value }))
              }
              className={fieldClass}
            />
          )}
        </Field>
        <Field id="relatorio-ate" label="Até">
          {(props) => (
            <input
              {...props}
              type="date"
              value={period.to}
              min={period.from}
              onChange={(e) =>
                e.target.value &&
                setPeriod((p) => ({ ...p, to: e.target.value }))
              }
              className={fieldClass}
            />
          )}
        </Field>
      </div>
      <button
        type="button"
        className={`${secondaryButtonClass} w-full sm:w-auto print:hidden`}
        onClick={() => window.print()}
      >
        Imprimir
      </button>

      {/* Também enquanto a congregação carrega: sem isso a tela fica um instante vazia, sem dizer que vem coisa. */}
      {choice.loading || (report.isPending && congregationId !== null) ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : report.isError ? (
        <ErrorAlert>{errorText(report.error)}</ErrorAlert>
      ) : (
        report.data && (
          <>
            <Section id="por-forma" title="Vendas por forma de pagamento">
              <MethodBar byMethod={report.data.byMethod} total={total} />
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={cellClass}>Forma</th>
                    <th className={numberClass}>Vendas</th>
                    <th className={numberClass}>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {METHODS.map((m) => (
                    <tr key={m}>
                      <td className={cellClass}>{METHOD_LABELS[m]}</td>
                      <td className={numberClass}>
                        {report.data.byMethod[m]?.count ?? 0}
                      </td>
                      <td className={numberClass}>
                        {formatMoney(report.data.byMethod[m]?.totalCents ?? 0)}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className={cellClass}>Total</td>
                    <td className={numberClass}>
                      {METHODS.reduce(
                        (sum, m) => sum + (report.data.byMethod[m]?.count ?? 0),
                        0,
                      )}
                    </td>
                    <td className={numberClass}>{formatMoney(total)}</td>
                  </tr>
                </tbody>
              </table>
              {report.data.cancelled.count > 0 && (
                <p className="mt-2 text-xs text-muted">
                  Fora dos totais: {report.data.cancelled.count}{' '}
                  {report.data.cancelled.count === 1
                    ? 'venda cancelada'
                    : 'vendas canceladas'}{' '}
                  ({formatMoney(report.data.cancelled.totalCents)}).
                </p>
              )}
            </Section>

            <Section id="por-produto" title="Vendas por produto">
              {report.data.byProduct.length === 0 ? (
                <p className="mt-2 text-sm text-soft-ink">
                  Nenhuma venda no período.
                </p>
              ) : (
                <>
                  <ProductBars products={report.data.byProduct} />
                  <table className={tableClass}>
                    <thead>
                      <tr>
                        <th className={cellClass}>Produto</th>
                        <th className={numberClass}>Qtd.</th>
                        <th className={numberClass}>Valor</th>
                        <th className={numberClass}>Mais vende</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.data.byProduct.map((p) => (
                        <tr key={p.productId}>
                          <td className={cellClass}>{p.name}</td>
                          <td className={numberClass}>{p.quantity}</td>
                          <td className={numberClass}>
                            {formatMoney(p.totalCents)}
                          </td>
                          <td className={numberClass}>{p.peakHour}h</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </Section>

            <Section id="por-dia" title="Vendas por dia">
              {report.data.byDay.length === 0 ? (
                <p className="mt-2 text-sm text-soft-ink">
                  Nenhuma venda no período.
                </p>
              ) : (
                <>
                  <DayColumns days={report.data.byDay} />
                  <table className={tableClass}>
                    <thead>
                      <tr>
                        <th className={cellClass}>Dia</th>
                        <th className={numberClass}>Vendas</th>
                        <th className={numberClass}>Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.data.byDay.map((d) => (
                        <tr key={d.date}>
                          <td className={cellClass}>{brDate(d.date)}</td>
                          <td className={numberClass}>{d.count}</td>
                          <td className={numberClass}>
                            {formatMoney(d.totalCents)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </Section>
          </>
        )
      )}

      <Section id="pendencias" title="Quem deve (fiado)">
        {debtors.isError ? (
          <ErrorAlert>{errorText(debtors.error)}</ErrorAlert>
        ) : (debtors.data?.debtors ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-soft-ink">Ninguém deve.</p>
        ) : (
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={cellClass}>Membro</th>
                <th className={numberClass}>Deve</th>
                <th className={numberClass}>Dias</th>
              </tr>
            </thead>
            <tbody>
              {(debtors.data?.debtors ?? []).map((d) => (
                <tr key={d.memberId}>
                  <td className={cellClass}>{d.fullName}</td>
                  <td className={numberClass}>{formatMoney(d.debtCents)}</td>
                  <td className={numberClass}>
                    {daysBetween(d.oldestOpenDate, date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section id="estoque-relatorio" title="Estoque">
        {stock.isError ? (
          <ErrorAlert>{errorText(stock.error)}</ErrorAlert>
        ) : (stock.data?.supplies ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-soft-ink">Nenhum insumo.</p>
        ) : (
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={cellClass}>Insumo</th>
                <th className={numberClass}>Saldo</th>
                <th className={numberClass}>Mínimo</th>
              </tr>
            </thead>
            <tbody>
              {(stock.data?.supplies ?? []).map((s) => (
                <tr key={s.id}>
                  <td className={cellClass}>
                    {s.name}
                    {s.belowMinimum && (
                      <span className="ml-1 text-xs font-medium text-alert-ink">
                        (abaixo do mínimo)
                      </span>
                    )}
                  </td>
                  <td className={numberClass}>
                    {formatAmount(s.balanceMilli, s.unit)}
                  </td>
                  <td className={numberClass}>
                    {formatAmount(s.minimumMilli, s.unit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}
