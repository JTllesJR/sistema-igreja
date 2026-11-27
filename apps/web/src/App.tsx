import { BrowserRouter, Route, Routes } from 'react-router';
import { RequireAuth } from './auth/RequireAuth';
import { AgendaPage } from './pages/AgendaPage';
import { AndamentoPage } from './pages/AndamentoPage';
import { AprovacoesPage } from './pages/AprovacoesPage';
import { AuditoriaPage } from './pages/AuditoriaPage';
import { EbdCaixaPage } from './pages/EbdCaixaPage';
import { EbdCargosPage } from './pages/EbdCargosPage';
import { EbdClassePage } from './pages/EbdClassePage';
import { EbdDomingoPage } from './pages/EbdDomingoPage';
import { EbdRelatorioPage } from './pages/EbdRelatorioPage';
import { EbdRevistasPage } from './pages/EbdRevistasPage';
import { CantinaCardapioPage } from './pages/CantinaCardapioPage';
import { CantinaCaixaPage } from './pages/CantinaCaixaPage';
import { CantinaClientesPage } from './pages/CantinaClientesPage';
import { CantinaPedidosPage } from './pages/CantinaPedidosPage';
import { CantinaVenderPage } from './pages/CantinaVenderPage';
import { CantinaCaixasPage } from './pages/CantinaCaixasPage';
import { CantinaEstoquePage } from './pages/CantinaEstoquePage';
import { CantinaFiadoPage } from './pages/CantinaFiadoPage';
import { CantinaRelatoriosPage } from './pages/CantinaRelatoriosPage';
import { CantinaPage } from './pages/CantinaPage';
import { EbdPage } from './pages/EbdPage';
import { EventoFormPage } from './pages/EventoFormPage';
import { EventoPage } from './pages/EventoPage';
import { CongregacaoFormPage } from './pages/CongregacaoFormPage';
import { CongregacoesPage } from './pages/CongregacoesPage';
import { ContaPage } from './pages/ContaPage';
import { ContasPage } from './pages/ContasPage';
import { ContribuicoesPage } from './pages/ContribuicoesPage';
import { InicioPage } from './pages/InicioPage';
import { LancamentoFormPage } from './pages/LancamentoFormPage';
import { LancamentosPage } from './pages/LancamentosPage';
import { LoginPage } from './pages/LoginPage';
import { MembroFichaPage } from './pages/MembroFichaPage';
import { MembroFormPage } from './pages/MembroFormPage';
import { MembrosPage } from './pages/MembrosPage';
import { MembrosImportarPage } from './pages/MembrosImportarPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PapeisPage } from './pages/PapeisPage';
import { PapelFormPage } from './pages/PapelFormPage';
import { RepassePage } from './pages/RepassePage';
import { ResumoFinanceiroPage } from './pages/ResumoFinanceiroPage';
import { TrocarSenhaPage } from './pages/TrocarSenhaPage';
import { UsuarioNovoPage } from './pages/UsuarioNovoPage';
import { UsuariosPage } from './pages/UsuariosPage';
import { AppShell } from './shell/AppShell';
import { PublicLayout } from './shell/PublicLayout';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* A entrada ocupa a tela inteira, com a faixa do brasão (ADR 0023). */}
        <Route path="entrar" element={<LoginPage />} />
        <Route element={<PublicLayout />}>
          <Route path="andamento" element={<AndamentoPage />} />
        </Route>
        <Route element={<RequireAuth allowPasswordChangePending />}>
          <Route element={<AppShell />}>
            <Route path="trocar-senha" element={<TrocarSenhaPage />} />
          </Route>
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<InicioPage />} />
            <Route
              path="financeiro/lancamentos"
              element={<LancamentosPage />}
            />
            <Route
              path="financeiro/lancamentos/entrada"
              element={<LancamentoFormPage mode="income" />}
            />
            <Route
              path="financeiro/lancamentos/saida"
              element={<LancamentoFormPage mode="expense" />}
            />
            <Route path="financeiro/contas" element={<ContasPage />} />
            <Route path="financeiro" element={<ResumoFinanceiroPage />} />
            <Route path="financeiro/aprovacoes" element={<AprovacoesPage />} />
            <Route
              path="financeiro/lancamentos/repasse"
              element={<RepassePage />}
            />
            <Route
              path="financeiro/contribuicoes"
              element={<ContribuicoesPage />}
            />
            <Route
              path="financeiro/contribuicoes/:memberId"
              element={<ContribuicoesPage />}
            />
            <Route path="usuarios" element={<UsuariosPage />} />
            <Route path="usuarios/novo" element={<UsuarioNovoPage />} />
            <Route path="papeis" element={<PapeisPage />} />
            <Route path="papeis/novo" element={<PapelFormPage />} />
            <Route path="papeis/:id" element={<PapelFormPage />} />
            <Route path="auditoria" element={<AuditoriaPage />} />
            <Route path="conta" element={<ContaPage />} />
            <Route path="membros" element={<MembrosPage />} />
            <Route path="membros/novo" element={<MembroFormPage />} />
            <Route path="membros/importar" element={<MembrosImportarPage />} />
            <Route path="membros/:id" element={<MembroFichaPage />} />
            <Route path="membros/:id/editar" element={<MembroFormPage />} />
            <Route path="agenda" element={<AgendaPage />} />
            <Route path="agenda/novo" element={<EventoFormPage />} />
            <Route path="agenda/eventos/:id" element={<EventoPage />} />
            <Route
              path="agenda/eventos/:id/editar"
              element={<EventoFormPage />}
            />
            <Route path="ebd" element={<EbdPage />} />
            <Route path="cantina" element={<CantinaPage />} />
            <Route path="cantina/cardapio" element={<CantinaCardapioPage />} />
            <Route path="cantina/estoque" element={<CantinaEstoquePage />} />
            <Route path="cantina/caixa" element={<CantinaCaixaPage />} />
            <Route path="cantina/vender" element={<CantinaVenderPage />} />
            <Route path="cantina/clientes" element={<CantinaClientesPage />} />
            <Route path="cantina/pedidos" element={<CantinaPedidosPage />} />
            <Route path="cantina/fiado" element={<CantinaFiadoPage />} />
            <Route path="cantina/caixas" element={<CantinaCaixasPage />} />
            <Route
              path="cantina/relatorios"
              element={<CantinaRelatoriosPage />}
            />
            <Route path="ebd/classes/:id" element={<EbdClassePage />} />
            <Route path="ebd/cargos" element={<EbdCargosPage />} />
            <Route path="ebd/caixa" element={<EbdCaixaPage />} />
            <Route path="ebd/revistas" element={<EbdRevistasPage />} />
            <Route path="ebd/domingos/:date" element={<EbdDomingoPage />} />
            <Route
              path="ebd/domingos/:date/relatorio"
              element={<EbdRelatorioPage />}
            />
            <Route path="congregacoes" element={<CongregacoesPage />} />
            <Route path="congregacoes/nova" element={<CongregacaoFormPage />} />
            <Route
              path="congregacoes/:id/editar"
              element={<CongregacaoFormPage />}
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
