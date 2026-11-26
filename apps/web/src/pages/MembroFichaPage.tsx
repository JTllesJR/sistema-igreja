import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import type {
  ManualEventType,
  MemberDetail,
  MemberStatus,
} from '@igreja/contracts';
import { ApiError } from '../auth/http';
import { hasPermission } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { summarizeAddress } from '../congregations/form';
import {
  ANONYMIZE_CONFIRMATION,
  EVENT_TYPE_LABELS,
  POSITION_LABELS,
  STATUSES,
  STATUS_LABELS,
  describeEvent,
  formatDate,
  formatPhone,
  isAnonymizeConfirmed,
} from '../members/form';
import { useMember, useMemberMutations } from '../members/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Notice } from '../ui/Notice';
import {
  backLinkClass,
  cardClass,
  dangerButtonClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import { useUsers } from '../users/queries';

const MANUAL_EVENTS: ManualEventType[] = ['BAPTISM', 'RECEPTION'];

function messageOf(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';
}

export function MembroFichaPage() {
  const { id = '' } = useParams();
  const query = useMember(id);
  const congregations = useCongregations();

  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando a ficha…
      </p>
    );
  }
  if (query.isError) {
    return (
      <section className={`${cardClass} space-y-3`}>
        <ErrorAlert>
          {query.error instanceof ApiError && query.error.status === 404
            ? 'Membro não encontrado.'
            : messageOf(query.error)}
        </ErrorAlert>
        <Link to="/membros" className={secondaryButtonClass}>
          Voltar para a lista
        </Link>
      </section>
    );
  }

  const names = new Map((congregations.data ?? []).map((c) => [c.id, c.name]));
  const congregationName = (congregationId: string | null) =>
    (congregationId && names.get(congregationId)) || 'outra congregação';

  return (
    <Ficha
      member={query.data}
      congregationName={congregationName}
      congregationOptions={congregations.data ?? []}
    />
  );
}

function Ficha({
  member,
  congregationName,
  congregationOptions,
}: {
  member: MemberDetail;
  congregationName: (id: string | null) => string;
  congregationOptions: { id: string; name: string; status: string }[];
}) {
  const session = useSession();
  const mutations = useMemberMutations();
  const [error, setError] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<MemberStatus | ''>('');
  const [destination, setDestination] = useState('');
  const [eventType, setEventType] = useState<ManualEventType>('BAPTISM');
  const [eventDate, setEventDate] = useState('');
  const [eventNotes, setEventNotes] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const fail = (caught: unknown) => {
    setDone(null);
    setError(messageOf(caught));
  };
  const { canEdit, canAnonymize } = member.capabilities;

  // Só oferece como destino o que a pessoa pode escrever (a API confere de novo e responde 403 se não puder).
  const destinations = congregationOptions.filter(
    (c) =>
      c.status === 'ACTIVE' &&
      c.id !== member.congregationId &&
      session.status === 'authenticated' &&
      hasPermission(session.user, 'members:write', c.id),
  );

  function changeStatus(event: FormEvent) {
    event.preventDefault();
    if (newStatus === '') return;
    setError(null);
    const label = STATUS_LABELS[newStatus];
    mutations.changeStatus.mutate(
      { id: member.id, request: { status: newStatus } },
      {
        onSuccess: () => {
          setNewStatus('');
          setDone(`Situação alterada para ${label}.`);
        },
        onError: fail,
      },
    );
  }

  // A transferência muda quem cuida do membro: confirma no diálogo do sistema antes de enviar.
  function transfer(event: FormEvent) {
    event.preventDefault();
    if (destination !== '') setTransferring(true);
  }

  function confirmTransfer() {
    setError(null);
    const to = congregationName(destination);
    mutations.transfer.mutate(
      { id: member.id, request: { congregationId: destination } },
      {
        onSuccess: () => {
          setTransferring(false);
          setDestination('');
          setDone(`Transferido para ${to}.`);
        },
        onError: (caught) => {
          setTransferring(false);
          fail(caught);
        },
      },
    );
  }

  function recordEvent(event: FormEvent) {
    event.preventDefault();
    if (eventDate === '') {
      setError('Informe a data em que o fato ocorreu.');
      return;
    }
    setError(null);
    mutations.recordEvent.mutate(
      {
        id: member.id,
        request: {
          type: eventType,
          occurredOn: eventDate,
          notes: eventNotes.trim() === '' ? null : eventNotes.trim(),
        },
      },
      {
        onSuccess: () => {
          setEventDate('');
          setEventNotes('');
          setDone(`${EVENT_TYPE_LABELS[eventType]} registrado na história.`);
        },
        onError: fail,
      },
    );
  }

  function anonymize() {
    if (!isAnonymizeConfirmed(typed)) return;
    setError(null);
    mutations.anonymize.mutate(member.id, {
      onSuccess: () => {
        setConfirming(false);
        setTyped('');
        setDone('Dados pessoais apagados.');
      },
      onError: fail,
    });
  }

  const busy = Object.values(mutations).some((m) => m.isPending);

  return (
    <div className="space-y-4">
      {/* No celular este "voltar" vai para o cabeçalho compacto (ADR 0034). */}
      <Link to="/membros" className={backLinkClass}>
        <Icon name="back" />
        Voltar para os membros
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{member.fullName}</h1>
          <p className="text-sm text-muted">
            {POSITION_LABELS[member.position]} ·{' '}
            {congregationName(member.congregationId)} ·{' '}
            {STATUS_LABELS[member.status]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {session.status === 'authenticated' &&
            hasPermission(session.user, 'access:manage-users') &&
            !member.anonymized && <SystemAccess memberId={member.id} />}
          {canEdit && (
            <Link
              to={`/membros/${member.id}/editar`}
              className={primaryButtonClass}
            >
              Editar
            </Link>
          )}
        </div>
      </div>

      <Notice>Dados sensíveis. Seu acesso a esta ficha foi registrado.</Notice>

      {member.anonymized && (
        <Notice tone="warn">
          Os dados pessoais deste membro foram apagados (anonimizados) e não
          podem mais ser alterados.
        </Notice>
      )}
      {error && <ErrorAlert>{error}</ErrorAlert>}
      {done && (
        <div role="status">
          <Notice>{done}</Notice>
        </div>
      )}

      <section aria-labelledby="dados" className={cardClass}>
        <h2 id="dados" className="font-semibold">
          Dados
        </h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <Item label="Cargo" value={POSITION_LABELS[member.position]} />
          <Item label="Nascimento" value={formatDate(member.birthDate)} />
          <Item label="Telefone" value={formatPhone(member.phone)} />
          <Item label="E-mail" value={member.email ?? '—'} />
          <Item label="Endereço" value={summarizeAddress(member.address)} />
        </dl>
      </section>

      {canEdit && (
        <section aria-labelledby="acoes" className={`${cardClass} space-y-5`}>
          <h2 id="acoes" className="font-semibold">
            Ações
          </h2>

          <form
            onSubmit={changeStatus}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="min-w-48 flex-1">
              <Field id="nova-situacao" label="Mudar a situação">
                {(props) => (
                  <select
                    {...props}
                    value={newStatus}
                    onChange={(e) =>
                      setNewStatus(e.target.value as MemberStatus | '')
                    }
                    className={fieldClass}
                  >
                    <option value="">Escolher</option>
                    {STATUSES.filter((s) => s !== member.status).map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
            <button
              type="submit"
              className={secondaryButtonClass}
              disabled={busy || newStatus === ''}
            >
              Mudar situação
            </button>
          </form>

          {destinations.length > 0 && (
            <form
              onSubmit={transfer}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="min-w-48 flex-1">
                <Field id="destino" label="Transferir para outra congregação">
                  {(props) => (
                    <select
                      {...props}
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      className={fieldClass}
                    >
                      <option value="">Escolher</option>
                      {destinations.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>
              <button
                type="submit"
                className={secondaryButtonClass}
                disabled={busy || destination === ''}
              >
                Transferir
              </button>
            </form>
          )}

          <form onSubmit={recordEvent} className="space-y-3">
            <p className="text-sm font-medium">Registrar um fato na história</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="tipo-fato" label="Tipo">
                {(props) => (
                  <select
                    {...props}
                    value={eventType}
                    onChange={(e) =>
                      setEventType(e.target.value as ManualEventType)
                    }
                    className={fieldClass}
                  >
                    {MANUAL_EVENTS.map((type) => (
                      <option key={type} value={type}>
                        {EVENT_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field id="data-fato" label="Data em que ocorreu">
                {(props) => (
                  <input
                    {...props}
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className={fieldClass}
                  />
                )}
              </Field>
            </div>
            <Field id="obs-fato" label="Observação (opcional)">
              {(props) => (
                <input
                  {...props}
                  type="text"
                  maxLength={500}
                  value={eventNotes}
                  onChange={(e) => setEventNotes(e.target.value)}
                  className={fieldClass}
                />
              )}
            </Field>
            <button
              type="submit"
              className={secondaryButtonClass}
              disabled={busy}
            >
              Registrar
            </button>
          </form>
        </section>
      )}

      {transferring && (
        <ConfirmDialog
          open
          title="Transferir o membro?"
          confirmLabel="Transferir"
          pending={mutations.transfer.isPending}
          onClose={() => setTransferring(false)}
          onConfirm={confirmTransfer}
        >
          <p>
            {member.fullName} passa a ser de {congregationName(destination)}. A
            mudança fica registrada na história.
          </p>
        </ConfirmDialog>
      )}

      <section aria-labelledby="historia" className={cardClass}>
        <h2 id="historia" className="font-semibold">
          História
        </h2>
        <ol className="mt-3 space-y-3">
          {member.history.map((event) => (
            <li key={event.id} className="text-sm">
              <p className="font-medium">
                {describeEvent(event, congregationName)}
              </p>
              <p className="text-muted">
                {formatDate(event.occurredOn)}
                {event.notes ? ` · ${event.notes}` : ''}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {canAnonymize && (
        <section
          aria-labelledby="anonimizar"
          className={`${cardClass} space-y-3 border-alert-line`}
        >
          <h2 id="anonimizar" className="font-semibold text-alert-ink">
            Apagar os dados pessoais (LGPD)
          </h2>
          <p className="text-sm text-soft-ink">
            Apaga nome, nascimento, telefone, e-mail, endereço e observações. A
            pessoa deixa de aparecer nas listas. A congregação e a situação
            ficam, para as contas da igreja continuarem fechando.{' '}
            <strong>Isto não pode ser desfeito.</strong>
          </p>
          {!confirming ? (
            <button
              type="button"
              className={smallButtonClass}
              onClick={() => setConfirming(true)}
            >
              Apagar os dados pessoais…
            </button>
          ) : (
            <div className="space-y-3">
              <Field
                id="confirmar"
                label={`Para confirmar, digite ${ANONYMIZE_CONFIRMATION}`}
              >
                {(props) => (
                  <input
                    {...props}
                    type="text"
                    autoComplete="off"
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    className={fieldClass}
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={dangerButtonClass}
                  disabled={busy || !isAnonymizeConfirmed(typed)}
                  onClick={anonymize}
                >
                  Apagar definitivamente
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => {
                    setConfirming(false);
                    setTyped('');
                  }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

/**
 * Para o Administrador: esta pessoa já entra no sistema? Se não, o atalho para dar acesso já ligado à ficha (ADR 0026).
 * Só o id vai na URL.
 */
function SystemAccess({ memberId }: { memberId: string }) {
  const users = useUsers();
  if (!users.data) return null;
  const linked = users.data.some((u) => u.memberId === memberId);
  return linked ? (
    <Link to="/usuarios" className={secondaryButtonClass}>
      Tem acesso ao sistema
    </Link>
  ) : (
    <Link
      to={`/usuarios/novo?membro=${memberId}`}
      className={secondaryButtonClass}
    >
      Dar acesso ao sistema
    </Link>
  );
}
