import { useState, type ReactNode } from 'react';
import { ApiError } from '../auth/http';
import { CanteenHeader } from '../canteen/CanteenHeader';
import {
  METHOD_LABELS,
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

      {report.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : report.isError ? (
        <ErrorAlert>{errorText(report.error)}</ErrorAlert>
      ) : (
        report.data && (
          <>
            <Section id="por-forma" title="Vendas por forma de pagamento">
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
              )}
            </Section>

            <Section id="por-dia" title="Vendas por dia">
              {report.data.byDay.length === 0 ? (
                <p className="mt-2 text-sm text-soft-ink">
                  Nenhuma venda no período.
                </p>
              ) : (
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
