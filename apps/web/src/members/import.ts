import {
  IMPORT_MAX_ROWS,
  type ImportMemberRowRequest,
} from '@igreja/contracts';
import { POSITION_LABELS, STATUS_LABELS } from './form';

/**
 * Importação de membros por planilha (ADR 0031), sem React. Aqui só se TRADUZ a planilha para o formato do cadastro;
 * nenhuma regra de negócio: quem valida nome, telefone, data, duplicado etc. é o domínio na API, linha a linha.
 * DADOS SENSÍVEIS: o arquivo é lido na memória do navegador e nada dele vai para `localStorage`, URL ou log.
 */

/** Colunas da planilha modelo, na ordem: cabeçalho e campo do contrato. O asterisco marca o único obrigatório. */
const COLUMNS = [
  ['Nome completo*', 'fullName'],
  ['Data de nascimento', 'birthDate'],
  ['Telefone', 'phone'],
  ['E-mail', 'email'],
  ['Situação', 'status'],
  ['Cargo', 'position'],
  ['Rua', 'street'],
  ['Número', 'number'],
  ['Complemento', 'complement'],
  ['Bairro', 'district'],
  ['Cidade', 'city'],
  ['UF', 'state'],
  ['CEP', 'postalCode'],
] as const;

type Column = (typeof COLUMNS)[number][1];

export const IMPORT_TEMPLATE_HEADERS = COLUMNS.map(([header]) => header);

const COLUMN_BY_HEADER = new Map<string, Column>(
  COLUMNS.map(([header, column]) => [normalize(header), column]),
);

const ADDRESS_COLUMNS = [
  'street',
  'number',
  'complement',
  'district',
  'city',
  'state',
  'postalCode',
] as const;

export type SheetCell = string | number | boolean | Date | null;

export type SheetResult =
  { ok: true; rows: ImportMemberRowRequest[] } | { ok: false; message: string };

/** Sem acentos, caixa, asterisco nem espaços nas pontas: "Situação*" e "situacao" são o mesmo cabeçalho. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\*/g, '')
    .trim()
    .toLowerCase();
}

const codeByLabel = (labels: Readonly<Record<string, string>>) =>
  new Map(
    Object.entries(labels).flatMap(([code, label]) => [
      [normalize(label), code],
      [normalize(code), code],
    ]),
  );
const STATUS_BY_LABEL = codeByLabel(STATUS_LABELS);
const POSITION_BY_LABEL = codeByLabel(POSITION_LABELS);

const pad = (value: number) => String(value).padStart(2, '0');

/** Célula como texto. Data do Excel vira `aaaa-mm-dd` (a biblioteca entrega meia-noite em UTC). */
function textOf(cell: SheetCell | undefined): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    return `${cell.getUTCFullYear()}-${pad(cell.getUTCMonth() + 1)}-${pad(cell.getUTCDate())}`;
  }
  return String(cell).trim();
}

/** `dd/mm/aaaa` (ou `d/m/aaaa`) → `aaaa-mm-dd`; qualquer outra coisa segue como veio, para o domínio recusar. */
function dateOf(cell: SheetCell | undefined): string {
  const text = textOf(cell);
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  return match
    ? `${match[3]}-${pad(Number(match[2]))}-${pad(Number(match[1]))}`
    : text;
}

/** O Excel guarda "01310-100" digitado sem hífen como o número 1310100: os zeros à esquerda voltam aqui. */
function postalCodeOf(cell: SheetCell | undefined): string {
  return typeof cell === 'number'
    ? String(cell).padStart(8, '0')
    : textOf(cell);
}

const orNull = (text: string) => (text === '' ? null : text);

/**
 * Converte as células da planilha (linha 1 = cabeçalhos) nas linhas do contrato. Recusa o arquivo inteiro só quando não
 * dá para começar: sem a coluna do nome, sem nenhuma linha ou acima do limite de linhas por envio.
 */
export function rowsFromSheet(cells: SheetCell[][]): SheetResult {
  const [headers = [], ...body] = cells;
  const index = new Map<Column, number>();
  // Coluna que não reconhecemos (ou repetida) seria ignorada, e os dados dela sumiriam sem aviso: melhor recusar.
  const ignored: string[] = [];
  headers.forEach((header, position) => {
    const text = textOf(header);
    if (text === '') return;
    const column = COLUMN_BY_HEADER.get(normalize(text));
    if (column && !index.has(column)) index.set(column, position);
    else ignored.push(text);
  });
  if (!index.has('fullName')) {
    return {
      ok: false,
      message:
        'A planilha não tem a coluna "Nome completo" na primeira linha. Use a planilha modelo.',
    };
  }
  if (ignored.length > 0) {
    return {
      ok: false,
      message: `Colunas não reconhecidas ou repetidas: ${ignored.join(', ')}. Use os nomes de coluna da planilha modelo (apague as colunas que não estão nela).`,
    };
  }

  const rows: ImportMemberRowRequest[] = [];
  body.forEach((row, position) => {
    const cell = (column: Column) => {
      const at = index.get(column);
      return at === undefined ? null : row[at];
    };
    // Linha só com espaços conta como vazia; com outros dados e sem nome, vai, e o domínio recusa o nome.
    if (row.every((value) => textOf(value) === '')) return;

    const address = Object.fromEntries(
      ADDRESS_COLUMNS.map((column) => [
        column,
        column === 'postalCode'
          ? postalCodeOf(cell(column))
          : textOf(cell(column)),
      ]),
    ) as Record<(typeof ADDRESS_COLUMNS)[number], string>;
    const hasAddress = ADDRESS_COLUMNS.some((column) => address[column] !== '');
    const status = textOf(cell('status'));
    const position_ = textOf(cell('position'));
    const fullName = textOf(cell('fullName'));

    const parsed: ImportMemberRowRequest = {
      line: position + 2,
      fullName,
      address: hasAddress
        ? {
            street: address.street,
            number: orNull(address.number),
            complement: orNull(address.complement),
            district: orNull(address.district),
            city: address.city,
            state: address.state,
            postalCode: orNull(address.postalCode),
          }
        : null,
    };
    for (const [column, value] of [
      ['birthDate', dateOf(cell('birthDate'))],
      ['phone', textOf(cell('phone'))],
      ['email', textOf(cell('email'))],
    ] as const) {
      if (value !== '') parsed[column] = value;
    }
    if (status !== '')
      parsed.status = STATUS_BY_LABEL.get(normalize(status)) ?? status;
    if (position_ !== '')
      parsed.position =
        POSITION_BY_LABEL.get(normalize(position_)) ?? position_;
    rows.push(parsed);
  });

  if (rows.length === 0) {
    return {
      ok: false,
      message: 'A planilha não tem nenhum membro preenchido.',
    };
  }
  if (rows.length > IMPORT_MAX_ROWS) {
    return {
      ok: false,
      message: `A planilha tem ${rows.length} membros; o limite é ${IMPORT_MAX_ROWS} por envio; divida em arquivos menores.`,
    };
  }
  return { ok: true, rows };
}
