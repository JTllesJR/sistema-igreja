import { describe, expect, it } from 'vitest';
import { readSheet } from 'read-excel-file/node';
import writeXlsxFile from 'write-excel-file/node';
import {
  IMPORT_TEMPLATE_HEADERS,
  rowsFromSheet,
  type SheetCell,
} from './import';

const H = IMPORT_TEMPLATE_HEADERS;

/** Uma linha na ordem do modelo, com só as colunas dadas preenchidas. */
function line(values: Partial<Record<(typeof H)[number], SheetCell>>) {
  return H.map((header) => values[header] ?? null);
}

describe('rowsFromSheet (planilha → linhas do contrato)', () => {
  it('acha as colunas pelo cabeçalho, em qualquer ordem e sem ligar para acento, caixa ou asterisco', () => {
    const result = rowsFromSheet([
      ['e-mail', 'NOME COMPLETO', 'Situacao'],
      ['ana@x.com', 'Ana Souza', 'Afastado'],
    ]);

    expect(result).toEqual({
      ok: true,
      rows: [
        {
          line: 2,
          fullName: 'Ana Souza',
          email: 'ana@x.com',
          status: 'AWAY',
          address: null,
        },
      ],
    });
  });

  it('coluna com nome desconhecido ou repetida: recusa, dizendo quais (os dados dela sumiriam sem aviso)', () => {
    expect(
      rowsFromSheet([
        ['Nome completo', 'Email', 'Celular', null, ''],
        ['Ana', 'ana@x.com', '81999998888', null, ''],
      ]),
    ).toEqual({
      ok: false,
      message: expect.stringMatching(/Email.*Celular/),
    });
    expect(
      rowsFromSheet([
        ['Nome completo', 'Telefone', 'Telefone'],
        ['Ana', '81999998888', '81988887777'],
      ]),
    ).toEqual({ ok: false, message: expect.stringContaining('Telefone') });
  });

  it('sem a coluna "Nome completo" a planilha inteira é recusada', () => {
    const result = rowsFromSheet([['E-mail'], ['ana@x.com']]);
    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining('Nome completo'),
    });
  });

  it('data como célula de data do Excel ou como texto dd/mm/aaaa vira aaaa-mm-dd; outro texto segue como veio', () => {
    const result = rowsFromSheet([
      [...H],
      line({
        'Nome completo*': 'A',
        'Data de nascimento': new Date(Date.UTC(1980, 1, 1)),
      }),
      line({ 'Nome completo*': 'B', 'Data de nascimento': '1/2/1980' }),
      line({ 'Nome completo*': 'C', 'Data de nascimento': 'ontem' }),
    ]);

    expect(result.ok && result.rows.map((row) => row.birthDate)).toEqual([
      '1980-02-01',
      '1980-02-01',
      'ontem',
    ]);
  });

  it('rótulos viram códigos; rótulo desconhecido segue como veio (a API recusa naquela linha)', () => {
    const result = rowsFromSheet([
      [...H],
      line({ 'Nome completo*': 'A', Cargo: 'diaconisa', Situação: 'Falecido' }),
      line({ 'Nome completo*': 'B', Cargo: 'Bispo', Situação: 'Sumido' }),
    ]);

    expect(result.ok && result.rows).toMatchObject([
      { position: 'DEACONESS', status: 'DECEASED' },
      { position: 'Bispo', status: 'Sumido' },
    ]);
  });

  it('número em coluna de texto vira texto e o CEP recupera os zeros que o Excel apagou', () => {
    const result = rowsFromSheet([
      [...H],
      line({
        'Nome completo*': 'A',
        Telefone: 81999998888,
        Rua: 'Rua A',
        Número: 100,
        Cidade: 'São Paulo',
        UF: 'SP',
        CEP: 1310100,
      }),
    ]);

    expect(result.ok && result.rows[0]).toMatchObject({
      phone: '81999998888',
      address: {
        street: 'Rua A',
        number: '100',
        city: 'São Paulo',
        state: 'SP',
        postalCode: '01310100',
      },
    });
  });

  it('linhas vazias são puladas e cada linha guarda o número dela no Excel', () => {
    const result = rowsFromSheet([
      [...H],
      line({ 'Nome completo*': 'A' }),
      line({}),
      line({ 'Nome completo*': '   ' }),
      line({ 'Nome completo*': 'B' }),
    ]);

    expect(result.ok && result.rows.map((row) => row.line)).toEqual([2, 5]);
  });

  it('endereço com só a cidade vai com rua vazia (o domínio diz o que falta)', () => {
    const result = rowsFromSheet([
      [...H],
      line({ 'Nome completo*': 'A', Cidade: 'Recife' }),
    ]);

    expect(result.ok && result.rows[0]!.address).toEqual({
      street: '',
      number: null,
      complement: null,
      district: null,
      city: 'Recife',
      state: '',
      postalCode: null,
    });
  });

  it('nenhuma linha preenchida ou mais de 500: recusa com a orientação', () => {
    expect(rowsFromSheet([[...H]])).toEqual({
      ok: false,
      message: expect.stringContaining('nenhum membro'),
    });
    const many = [
      [...H],
      ...Array.from({ length: 501 }, (_, i) =>
        line({ 'Nome completo*': `P${i}` }),
      ),
    ];
    expect(rowsFromSheet(many)).toEqual({
      ok: false,
      message: expect.stringContaining('divida'),
    });
  });

  it('de ponta a ponta com um .xlsx de verdade: gerado e lido pelas bibliotecas', async () => {
    const file = await writeXlsxFile([
      [...H],
      line({
        'Nome completo*': 'Ana Souza',
        'Data de nascimento': {
          value: new Date(Date.UTC(1980, 1, 1)),
          type: Date,
          format: 'dd/mm/yyyy',
        } as never,
        CEP: 1310100,
      }),
      line({}),
      line({ 'Nome completo*': 'Bruno Lima', Cargo: 'Pastor' }),
    ]).toBuffer();

    const result = rowsFromSheet((await readSheet(file)) as SheetCell[][]);

    expect(result.ok && result.rows).toMatchObject([
      { line: 2, fullName: 'Ana Souza', birthDate: '1980-02-01' },
      { line: 4, fullName: 'Bruno Lima', position: 'PASTOR' },
    ]);
  });
});
