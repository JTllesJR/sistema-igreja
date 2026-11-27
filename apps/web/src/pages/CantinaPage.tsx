import { Link } from 'react-router';
import { CanteenHeader } from '../canteen/CanteenHeader';
import {
  useCanteenCongregation,
  useProducts,
  useStock,
} from '../canteen/queries';

const tileClass =
  'flex min-h-24 flex-col justify-center gap-1 rounded-xl border border-hairline bg-surface p-4 hover:bg-canvas';

/**
 * A entrada da Cantina (ADR 0027): botões grandes para cada parte, do jeito que se usa no celular. Para quem tem só a
 * Cantina, é a tela inicial.
 */
export function CantinaPage() {
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const products = useProducts(congregationId);
  const stock = useStock(congregationId);
  const suffix = congregationId ? `?congregacao=${congregationId}` : '';
  const active = (products.data ?? []).filter((p) => p.active).length;
  const low = (stock.data?.supplies ?? []).filter((s) => s.belowMinimum).length;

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
        <nav
          aria-label="Partes da Cantina"
          className="grid gap-3 sm:grid-cols-2"
        >
          {/* Texto fixo de propósito: ler o caixa ou o fiado aqui leria nomes de membros só por abrir a tela. */}
          <Link to={`/cantina/vender${suffix}`} className={tileClass}>
            <span className="text-lg font-semibold">Vender</span>
            <span className="text-sm text-muted">
              Escolher os itens e cobrar
            </span>
          </Link>
          <Link to={`/cantina/caixa${suffix}`} className={tileClass}>
            <span className="text-lg font-semibold">Caixa</span>
            <span className="text-sm text-muted">
              Abrir o caixa, movimentos, vendas do dia e fechamento
            </span>
          </Link>
          <Link to={`/cantina/fiado${suffix}`} className={tileClass}>
            <span className="text-lg font-semibold">Fiado</span>
            <span className="text-sm text-muted">
              Quem deve, receber e o limite
            </span>
          </Link>
          <Link to={`/cantina/clientes${suffix}`} className={tileClass}>
            <span className="text-lg font-semibold">Clientes</span>
            <span className="text-sm text-muted">
              Quem compra e não é membro
            </span>
          </Link>
          <Link to={`/cantina/caixas${suffix}`} className={tileClass}>
            <span className="text-lg font-semibold">Fechamentos</span>
            <span className="text-sm text-muted">
              Os caixas de cada dia: esperado, contado e diferença
            </span>
          </Link>
          <Link to={`/cantina/relatorios${suffix}`} className={tileClass}>
            <span className="text-lg font-semibold">Relatórios</span>
            <span className="text-sm text-muted">
              Vendas por forma, por dia e por produto; para imprimir
            </span>
          </Link>
          <Link to={`/cantina/cardapio${suffix}`} className={tileClass}>
            <span className="text-lg font-semibold">Cardápio</span>
            <span className="text-sm text-muted">
              {products.data
                ? `${active} ${active === 1 ? 'produto à venda' : 'produtos à venda'}`
                : 'Produtos e preços'}
            </span>
          </Link>
          <Link to={`/cantina/estoque${suffix}`} className={tileClass}>
            <span className="text-lg font-semibold">Estoque</span>
            <span className="text-sm text-muted">
              {low > 0
                ? `${low} ${low === 1 ? 'insumo abaixo' : 'insumos abaixo'} do mínimo`
                : 'Insumos, compras e saídas'}
            </span>
          </Link>
        </nav>
      )}
    </div>
  );
}
