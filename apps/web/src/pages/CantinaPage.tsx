import { Link } from 'react-router';
import { hasPermission } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { CanteenHeader } from '../canteen/CanteenHeader';
import { METHOD_LABELS, openSince, todayStatus } from '../canteen/logic';
import {
  useCanteenCongregation,
  useOpenOrdersCount,
  useProducts,
  useRegisters,
  useSalesReport,
  useStock,
} from '../canteen/queries';
import { today } from '../finance/logic';
import { formatMoney } from '../ui/money';
import { Badge } from '../ui/Notice';

const tileClass =
  'flex min-h-20 flex-col justify-center gap-0.5 rounded-[18px] bg-surface p-3 active:bg-track hover:bg-canvas';
const cardClass =
  'block rounded-[22px] bg-surface p-4 shadow-[0_8px_20px_-14px_rgb(14_26_51/0.45)] active:bg-track motion-safe:animate-rise';

/**
 * A entrada da Cantina (ADR 0027): para quem tem só a Cantina, é a tela inicial. No topo, o vendido hoje e os pedidos
 * abertos; embaixo, os atalhos. Lê só consultas SEM nomes (histórico de caixas, relatório e o resumo dos pedidos), para
 * abrir a tela não ler dado pessoal nem encher a trilha (ADR 0013).
 */
export function CantinaPage() {
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const products = useProducts(congregationId);
  const stock = useStock(congregationId);
  const suffix = congregationId ? `?congregacao=${congregationId}` : '';
  const active = (products.data ?? []).filter((p) => p.active).length;
  const low = (stock.data?.supplies ?? []).filter((s) => s.belowMinimum).length;
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const seesCash =
    user !== null &&
    congregationId !== null &&
    hasPermission(user, 'canteen:cash-read', congregationId);

  if (choice.loading) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando…
      </p>
    );
  }
  return (
    <div className="space-y-5">
      <CanteenHeader title="Cantina" choice={choice} back={false} />
      {congregationId !== null && (
        <>
          {seesCash && (
            <SoldToday congregationId={congregationId} suffix={suffix} />
          )}
          <OpenOrders congregationId={congregationId} suffix={suffix} />
          <nav
            aria-label="Partes da Cantina"
            className="grid grid-cols-2 gap-2"
          >
            {[
              ['caixa', 'Caixa', 'Abrir, movimentos e fechar'],
              [
                'cardapio',
                'Cardápio',
                products.data
                  ? `${active} ${active === 1 ? 'produto à venda' : 'produtos à venda'}`
                  : 'Produtos, fotos e preços',
              ],
              ['fiado', 'Fiado', 'Quem deve e o limite'],
              ['clientes', 'Clientes', 'Quem não é membro'],
              [
                'estoque',
                'Estoque',
                low > 0
                  ? `${low} ${low === 1 ? 'insumo abaixo' : 'insumos abaixo'} do mínimo`
                  : 'Insumos e saídas',
              ],
              ['caixas', 'Fechamentos', 'Esperado e contado'],
              ['relatorios', 'Relatórios', 'Gráficos e impressão'],
            ].map(([path, label, hint]) => (
              <Link
                key={path}
                to={`/cantina/${path}${suffix}`}
                className={tileClass}
              >
                <span className="font-extrabold">{label}</span>
                <span className="text-[13px] leading-snug text-soft-ink">
                  {hint}
                </span>
              </Link>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}

/** O vendido hoje, do caixa de hoje (sem nomes). Fiado à parte: não é dinheiro que entrou. */
function SoldToday({
  congregationId,
  suffix,
}: {
  congregationId: string;
  suffix: string;
}) {
  const date = today();
  const period = { congregationId, from: date, to: date };
  const registers = useRegisters(period);
  const report = useSalesReport(period);
  if (registers.isPending) {
    return (
      <div className={`${cardClass} h-32 animate-pulse`} aria-hidden="true" />
    );
  }
  const session = registers.data?.find((r) => r.date === date);
  const status = todayStatus(session);
  const to = `/cantina/caixa${suffix}`;
  if (status === 'not-open') {
    return (
      <Link to={to} className={cardClass}>
        <span className="block text-[13px] font-bold text-soft-ink uppercase">
          Vendido hoje
        </span>
        <span className="mt-1 block text-xl font-extrabold">Caixa fechado</span>
        <span className="mt-1 block font-bold text-gold-ink">
          Abrir o caixa ›
        </span>
      </Link>
    );
  }
  const sales: Partial<Record<string, number>> =
    session?.totals.salesCents ?? {};
  const paid = (['CASH', 'PIX', 'CARD'] as const).map(
    (m) => [m, sales[m] ?? 0] as const,
  );
  const total = paid.reduce((sum, [, v]) => sum + v, 0);
  const credit = sales.CREDIT ?? 0;
  const count = Object.values(report.data?.byMethod ?? {}).reduce(
    (sum, m) => sum + m.count,
    0,
  );
  return (
    <Link to={to} className={cardClass}>
      <span className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-bold text-soft-ink uppercase">
          Vendido hoje
        </span>
        {status === 'closed' && <Badge tone="neutral">Caixa fechado</Badge>}
      </span>
      <span className="mt-1 flex items-baseline gap-2">
        <span className="text-[34px] leading-none font-extrabold tracking-tight tabular-nums">
          {formatMoney(total)}
        </span>
        {report.data && (
          <span className="text-sm font-bold text-soft-ink">
            {count} {count === 1 ? 'venda' : 'vendas'}
          </span>
        )}
      </span>
      <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {paid.map(([m, v]) => (
          <span key={m}>
            <span className="text-soft-ink">{METHOD_LABELS[m]}</span>{' '}
            <span className="font-bold tabular-nums">{formatMoney(v)}</span>
          </span>
        ))}
      </span>
      {credit > 0 && (
        <span className="mt-1 block text-sm text-soft-ink">
          Vendido fiado:{' '}
          <span className="font-bold tabular-nums">{formatMoney(credit)}</span>
        </span>
      )}
    </Link>
  );
}

/** Os pedidos abertos (sem nomes): quantos, quanto e, se houver, o lembrete do mais antigo. */
function OpenOrders({
  congregationId,
  suffix,
}: {
  congregationId: string;
  suffix: string;
}) {
  const summary = useOpenOrdersCount(congregationId).data;
  if (!summary) {
    return (
      <div className={`${cardClass} h-24 animate-pulse`} aria-hidden="true" />
    );
  }
  const since = summary.oldestCreatedAt
    ? openSince(summary.oldestCreatedAt, today())
    : null;
  return (
    <Link to={`/cantina/pedidos${suffix}`} className={cardClass}>
      <span className="block text-[13px] font-bold text-soft-ink uppercase">
        Pedidos abertos
      </span>
      {summary.count === 0 ? (
        <span className="mt-1 block text-lg font-extrabold">
          Nenhum pedido aberto
        </span>
      ) : (
        <>
          <span className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold">
              {summary.count} {summary.count === 1 ? 'aberto' : 'abertos'}
            </span>
            <span className="text-lg font-extrabold tabular-nums">
              {formatMoney(summary.totalCents)}
            </span>
          </span>
          <span className="block text-sm text-soft-ink">
            esperando pagamento
          </span>
          {since && since.days > 0 && (
            <span className="mt-2 block">
              <Badge tone="wait">O mais antigo é de {since.date}</Badge>
            </span>
          )}
        </>
      )}
    </Link>
  );
}
