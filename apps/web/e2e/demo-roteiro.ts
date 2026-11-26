/**
 * O que testar com cada papel (para a anotação da demonstração, `demo-logins.md`). Uma lista curta por papel, do que a
 * pessoa PODE fazer e do que ela NÃO deve conseguir: os dois lados são o que um teste automatizado futuro confere.
 */
export const ROLE_GUIDE: Record<string, { pode: string[]; naoPode: string[] }> =
  {
    Administrador: {
      pode: [
        'Ver tudo no menu (financeiro, membros, agenda, EBD, congregações, usuários, papéis, trilha).',
        'Criar usuário (com e sem ficha de membro), atribuir e remover papel, redefinir senha, desativar.',
        'Criar papel personalizado no editor de papéis; ver a trilha de auditoria.',
        'Na ficha de um membro: "Dar acesso ao sistema".',
      ],
      naoPode: [
        'Remover o próprio papel de Administrador se for o único (o sistema recusa).',
      ],
    },
    Tesoureiro: {
      pode: [
        'Lançar entrada e pedir saída na sua congregação; ver contas, saldos e contribuições.',
        'Ver a Agenda.',
        'Ver o "Caixa da EBD" (saldo e extrato), sem lançar.',
        'Ver o "Caixa da Cantina": os caixas de cada dia, sangrias, despesas e o fechamento (sem quem deve).',
      ],
      naoPode: [
        'Aprovar o próprio pedido (separação de funções).',
        'Ver fichas de membros (só a busca mínima do financeiro).',
        'Ver alunos e frequência da EBD.',
      ],
    },
    Dirigente: {
      pode: [
        'Membros da sua congregação: cadastrar, editar, transferir, anonimizar.',
        'Financeiro da congregação (ler, aprovar quando atua na sede).',
        'Agenda: cadastrar eventos só na sua congregação.',
        'EBD da sua congregação: classes, alunos, cargos, chamada, fechar o domingo, caixa e revistas.',
      ],
      naoPode: ['Ver ou mexer em outra congregação (a outra some das listas).'],
    },
    Secretário: {
      pode: [
        'Membros da igreja toda: cadastrar, editar, histórico.',
        'Importar membros por planilha (Membros > Importar planilha): baixar o modelo, enviar, ver a prévia e importar.',
        'Agenda: cadastrar, mudar uma data, cancelar só uma data, excluir; ver o aviso de conflito de local.',
      ],
      naoPode: ['Anonimizar membro; financeiro; EBD.'],
    },
    Diretoria: {
      pode: [
        'Aprovar e recusar os pedidos de saída na fila da sede; ver o resumo consolidado.',
        'Ver membros, a trilha de auditoria, a Agenda e a EBD (sem lançar).',
      ],
      naoPode: ['Lançar no financeiro; aprovar o próprio pedido.'],
    },
    'Secretário da EBD': {
      pode: [
        'Classes, alunos (membro ou não), matrícula, professores e cargos com mandato.',
        'O domingo: chamada por nome, visitantes, oferta; fechar e reabrir com motivo; o Relatório Dominical.',
        'Caixa da EBD (entrada, saída, estorno) e revistas por trimestre.',
      ],
      naoPode: [
        'Ver o financeiro ou as fichas dos membros (só a busca mínima da EBD).',
      ],
    },
    Cantina: {
      pode: [
        'No celular: o menu tem só a Cantina, e entrar leva direto a ela.',
        'Cardápio (produto, preço, tirar do caixa) e estoque (insumo, entrada, consumo, perda com motivo, desfazer).',
        'Caixa: abrir com troco, vender tocando nos produtos, cobrar em dinheiro (com troco), PIX, cartão ou fiado.',
        'Fiado: só para membro; ver quem deve, receber parte, definir o limite; cancelar venda ou recebimento com motivo.',
        'Reforço, sangria e despesa (com estorno); fechar o caixa contando a gaveta; ver fechamentos e relatórios (imprimir).',
        'Ver o aviso de insumo abaixo do mínimo.',
      ],
      naoPode: [
        'Ver membros, congregações, financeiro, EBD ou agenda; tirar do estoque mais do que tem.',
        'Vender fiado para quem deve há mais de um mês ou passaria do limite; cancelar fiado já pago.',
        'Vender, cancelar ou lançar movimento num caixa já fechado.',
      ],
    },
  };

/** Os logins criados nas igrejas que já existiam (demo-existentes.e2e.ts escreve; demo-anotacoes.e2e.ts lê). */
export const EXISTING_FILE = new URL(
  './.cache/demo-existentes.json',
  import.meta.url,
);

export interface DemoPerson {
  role: string;
  scope: string;
  name: string;
  email: string;
  password: string;
}
export interface DemoChurch {
  churchName: string;
  people: DemoPerson[];
}
