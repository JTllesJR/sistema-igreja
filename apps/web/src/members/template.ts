import writeXlsxFile from 'write-excel-file/browser';
import { POSITION_LABELS, STATUS_LABELS } from './form';
import { IMPORT_TEMPLATE_HEADERS } from './import';

const EXAMPLE = [
  'Maria da Silva',
  '10/05/1990',
  '(81) 99999-8888',
  'maria@exemplo.com',
  'Ativo',
  'Membro',
  'Rua das Flores',
  '100',
  'Apto 2',
  'Centro',
  'Recife',
  'PE',
  '50000-000',
];

/**
 * Gera e baixa a planilha modelo, no navegador (ADR 0031). A aba "Membros" tem só os cabeçalhos, para o exemplo nunca
 * virar um membro; o exemplo e os valores aceitos ficam na aba "Instruções".
 */
export async function downloadMembersTemplate(): Promise<void> {
  const bold = (value: string) => ({ value, fontWeight: 'bold' as const });
  await writeXlsxFile([
    {
      sheet: 'Membros',
      data: [IMPORT_TEMPLATE_HEADERS.map(bold)],
      columns: IMPORT_TEMPLATE_HEADERS.map(() => ({ width: 20 })),
      stickyRowsCount: 1,
    },
    {
      sheet: 'Instruções',
      columns: [{ width: 22 }, { width: 70 }],
      data: [
        [bold('Como preencher'), null],
        [
          '1.',
          'Preencha a aba "Membros", um membro por linha, a partir da linha 2.',
        ],
        [
          '2.',
          'Só "Nome completo" é obrigatório. Deixe em branco o que não souber.',
        ],
        [
          '3.',
          'Data no formato dd/mm/aaaa. Telefone com DDD. CEP com hífen (01310-100).',
        ],
        [
          '4.',
          'Endereço: se preencher, informe ao menos Rua, Cidade e UF (sigla, ex.: PE).',
        ],
        [
          '5.',
          'Até 500 membros por arquivo. Todos vão para a congregação escolhida na tela.',
        ],
        [
          '6.',
          'Quem já está cadastrado (mesmo nome e mesmo e-mail ou nascimento) é recusado.',
        ],
        [null, null],
        [bold('Situação aceita'), Object.values(STATUS_LABELS).join(', ')],
        [bold('Cargo aceito'), Object.values(POSITION_LABELS).join(', ')],
        [null, null],
        [bold('Exemplo (não copie para a aba Membros)'), null],
        ...IMPORT_TEMPLATE_HEADERS.map((header, index) => [
          header,
          EXAMPLE[index] ?? null,
        ]),
      ],
    },
  ]).toFile('modelo-importacao-membros.xlsx');
}
