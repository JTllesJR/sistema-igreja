import { useState, type ChangeEvent } from 'react';
import { Link } from 'react-router';
import type {
  ImportMemberRowRequest,
  ImportPreviewResponse,
} from '@igreja/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useApis } from '../api/context';
import { ApiError } from '../auth/http';
import { hasPermission } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { rowsFromSheet, type SheetCell } from '../members/import';
import { MEMBERS_KEY } from '../members/queries';
import { ErrorAlert, Field } from '../ui/Field';
import { Badge } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';

const FIELD_LABELS: Readonly<Record<string, string>> = {
  fullName: 'Nome',
  birthDate: 'Nascimento',
  phone: 'Telefone',
  email: 'E-mail',
  status: 'Situação',
  position: 'Cargo',
  street: 'Rua',
  city: 'Cidade',
  state: 'UF',
  postalCode: 'CEP',
};

const message = (error: unknown) =>
  error instanceof ApiError || error instanceof Error
    ? error.message
    : 'Não foi possível ler a planilha.';

/**
 * Importação de membros por planilha (ADR 0031): baixar o modelo, enviar o .xlsx, ver a prévia com o erro de cada
 * linha e importar tudo ou nada. O arquivo é lido NO NAVEGADOR; a API recebe as linhas e valida pelo domínio.
 */
export function MembrosImportarPage() {
  const session = useSession();
  const { members } = useApis();
  const queryClient = useQueryClient();
  const congregations = useCongregations();
  const [congregationId, setCongregationId] = useState('');
  const [rows, setRows] = useState<ImportMemberRowRequest[]>([]);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState<number | null>(null);

  // Escrever E ler: a prévia mostra quem já está cadastrado (a API confere de novo).
  const allowed = (congregations.data ?? []).filter(
    (c) =>
      c.status === 'ACTIVE' &&
      session.status === 'authenticated' &&
      hasPermission(session.user, 'members:write', c.id) &&
      hasPermission(session.user, 'members:read', c.id),
  );

  const reset = () => {
    setRows([]);
    setPreview(null);
    setProblem(null);
    setImported(null);
  };

  async function check(nextRows: ImportMemberRowRequest[], target: string) {
    setPreview(
      await members.importPreview({ congregationId: target, rows: nextRows }),
    );
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // permite reenviar o mesmo arquivo depois de corrigi-lo
    reset();
    if (!file) return;
    setBusy(true);
    try {
      const { default: readXlsxFile } = await import('read-excel-file/browser');
      const sheets = await readXlsxFile(file);
      const sheet =
        sheets.find((s) => s.sheet.trim().toLowerCase() === 'membros') ??
        sheets[0];
      const result = rowsFromSheet((sheet?.data ?? []) as SheetCell[][]);
      if (!result.ok) {
        setProblem(result.message);
        return;
      }
      setRows(result.rows);
      await check(result.rows, congregationId);
    } catch (error) {
      setProblem(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível ler o arquivo. Envie uma planilha .xlsx (use a planilha modelo).',
      );
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    setBusy(true);
    setProblem(null);
    try {
      const result = await members.importMembers({ congregationId, rows });
      setImported(result.imported);
      setRows([]);
      setPreview(null);
      await queryClient.invalidateQueries({ queryKey: MEMBERS_KEY });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === 'members.import_has_errors'
      ) {
        // A prévia ficou velha (alguém cadastrou nesse meio-tempo): refaz para mostrar quais linhas.
        await check(rows, congregationId).catch(() => undefined);
      }
      setProblem(message(error));
    } finally {
      setBusy(false);
    }
  }

  const nameOf = new Map(rows.map((row) => [row.line, row.fullName]));
  const withErrors = preview?.rows.filter((row) => row.errors.length > 0) ?? [];
  const ready = (preview?.rows.length ?? 0) - withErrors.length;

  return (
    <section aria-labelledby="importar" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="importar" className="text-xl font-semibold">
            Importar membros
          </h1>
          <p className="text-sm text-muted">
            Baixe a planilha modelo, preencha no Excel e envie. Nada é gravado
            antes de você conferir a prévia.
          </p>
        </div>
        <Link to="/membros" className={secondaryButtonClass}>
          Voltar para a lista
        </Link>
      </div>

      <div className={`${cardClass} space-y-4`}>
        <Field
          id="congregacao"
          label="Congregação"
          hint="Todos os membros da planilha vão para esta congregação."
        >
          {(props) => (
            <select
              {...props}
              value={congregationId}
              onChange={(e) => {
                setCongregationId(e.target.value);
                reset();
              }}
              className={fieldClass}
            >
              <option value="">Escolher</option>
              {allowed.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <div className="flex flex-wrap items-end gap-3">
          <button
            type="button"
            className={secondaryButtonClass}
            // Só carrega o gerador de .xlsx quem pede o modelo.
            onClick={() =>
              void import('../members/template').then((m) =>
                m.downloadMembersTemplate(),
              )
            }
          >
            Baixar planilha modelo
          </button>
          {/* min-w-0: o campo nativo de arquivo tem largura própria e estouraria a tela de 320 px. */}
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="arquivo" className="text-sm font-medium">
              Planilha preenchida (.xlsx)
            </label>
            <input
              id="arquivo"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={congregationId === '' || busy}
              onChange={(e) => void onFile(e)}
              className="mt-1 block w-full max-w-full text-sm file:mr-3 file:h-11 file:rounded-xl file:border-0 file:bg-track file:px-3 file:font-semibold file:text-ink"
            />
          </div>
        </div>
        {congregationId === '' && (
          <p className="text-sm text-muted">
            Escolha a congregação para enviar a planilha.
          </p>
        )}
      </div>

      {/* Uma região de status SEMPRE na página: leitores de tela só anunciam com confiança o texto que muda nela. */}
      <p role="status" className="text-sm">
        {busy
          ? 'Conferindo a planilha...'
          : imported !== null
            ? imported === 1
              ? '1 membro importado.'
              : `${imported} membros importados.`
            : preview
              ? `Prévia: ${preview.rows.length} linhas · ${ready} prontas · ${withErrors.length} com erro.`
              : ''}
        {!busy && imported !== null && (
          <>
            {' '}
            <Link to="/membros" className="font-medium underline">
              Ver a lista de membros
            </Link>
          </>
        )}
      </p>
      {problem && <ErrorAlert>{problem}</ErrorAlert>}

      {preview && (
        <div className={`${cardClass} space-y-3`}>
          <h2 className="font-semibold">Prévia</h2>
          <div className="overflow-x-auto">
            <table
              aria-label="Prévia da importação"
              className="w-full border-collapse text-sm"
            >
              <thead>
                <tr className="border-b border-hairline text-left">
                  <th scope="col" className="py-1 pr-3">
                    Linha
                  </th>
                  <th scope="col" className="py-1 pr-3">
                    Nome
                  </th>
                  <th scope="col" className="py-1">
                    Resultado
                  </th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.line} className="border-b border-hairline">
                    <td className="py-1 pr-3 align-top">{row.line}</td>
                    <td className="py-1 pr-3 align-top">
                      {nameOf.get(row.line) || '—'}
                    </td>
                    <td className="py-1 align-top">
                      {row.errors.length === 0 ? (
                        <Badge tone="done">Pronta</Badge>
                      ) : (
                        row.errors.map((error) => (
                          <p key={error.field} className="text-alert-ink">
                            {FIELD_LABELS[error.field] ?? error.field}:{' '}
                            {error.message}
                          </p>
                        ))
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {withErrors.length > 0 ? (
            <p className="text-sm">
              Corrija as linhas com erro na planilha e envie de novo. Nenhum
              membro é importado enquanto houver erro.
            </p>
          ) : (
            <button
              type="button"
              className={primaryButtonClass}
              disabled={busy}
              onClick={() => void runImport()}
            >
              {ready === 1 ? 'Importar 1 membro' : `Importar ${ready} membros`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
