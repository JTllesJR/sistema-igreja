import { useState } from 'react';
import { Link } from 'react-router';
import type { Role, UserSummary } from '@igreja/contracts';
import { ApiError } from '../auth/http';
import { useSession } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { Badge } from '../ui/Notice';
import { TemporaryPasswordNotice } from '../ui/TemporaryPasswordNotice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import {
  STATUS_LABELS,
  describeAssignment,
  displayName,
  formatLastLogin,
  isWholeChurchOnly,
  toAssignmentRequest,
} from '../users/logic';
import { ActionSheet } from '../ui/MobileSheets';
import { Avatar } from '../users/Avatar';
import { MemberPick } from '../users/MemberPick';
import { useRoles, useUserMutations, useUsers } from '../users/queries';

function messageOf(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';
}

export function UsuariosPage() {
  const session = useSession();
  const users = useUsers();
  const roles = useRoles();
  const congregations = useCongregations();
  const mutations = useUserMutations();
  const [error, setError] = useState<string | null>(null);
  // Senha temporária de uma redefinição: só no estado desta tela (a mutação usa gcTime 0).
  const [reset, setReset] = useState<{
    email: string;
    password: string;
  } | null>(null);
  // Ação séria à espera de confirmação no diálogo do sistema (ADR 0021): o que perguntar e o que fazer se a pessoa confirmar.
  const [confirming, setConfirming] = useState<{
    title: string;
    text: string;
    confirmLabel: string;
    run: () => void;
  } | null>(null);

  const names = new Map((congregations.data ?? []).map((c) => [c.id, c.name]));
  const congregationName = (id: string) => names.get(id) ?? 'Congregação';
  const myId = session.status === 'authenticated' ? session.user.id : null;

  function resetPassword(user: UserSummary) {
    setConfirming({
      title: 'Redefinir a senha?',
      text: `${displayName(user)} será desconectada de todos os aparelhos e receberá uma senha temporária nova.`,
      confirmLabel: 'Redefinir',
      run: () => {
        setError(null);
        setReset(null);
        mutations.resetPassword.mutate(user.id, {
          onSuccess: (result) =>
            setReset({
              email: result.user.email,
              password: result.temporaryPassword,
            }),
          onError: (e) => setError(messageOf(e)),
        });
      },
    });
  }

  function toggle(user: UserSummary) {
    const disabling = user.status === 'ACTIVE';
    const run = () => {
      setError(null);
      (disabling ? mutations.disable : mutations.enable).mutate(user.id, {
        onError: (e) => setError(messageOf(e)),
      });
    };
    // Reativar devolve o acesso: não precisa de pergunta. Desativar tira na hora.
    if (!disabling) return run();
    setConfirming({
      title: 'Desativar o usuário?',
      text: `${displayName(user)} perde o acesso e é desconectada na hora.`,
      confirmLabel: 'Desativar',
      run,
    });
  }

  function revoke(user: UserSummary, role: UserSummary['roles'][number]) {
    setConfirming({
      title: 'Remover o papel?',
      text: `${displayName(user)} deixa de ter "${describeAssignment(role, congregationName)}".`,
      confirmLabel: 'Remover',
      run: () => {
        setError(null);
        mutations.revokeRole.mutate(
          {
            id: user.id,
            request: {
              roleId: role.roleId,
              congregationId: role.congregationId,
            },
          },
          { onError: (e) => setError(messageOf(e)) },
        );
      },
    });
  }

  function link(user: UserSummary, memberId: string | null, done?: () => void) {
    const run = () => {
      setError(null);
      mutations.linkMember.mutate(
        { id: user.id, memberId },
        { onSuccess: done, onError: (e) => setError(messageOf(e)) },
      );
    };
    if (memberId !== null) return run();
    setConfirming({
      title: 'Desligar da ficha de membro?',
      text: `A conta de ${displayName(user)} continua funcionando; só deixa de apontar para a ficha.`,
      confirmLabel: 'Desligar',
      run,
    });
  }

  const busy = Object.values(mutations).some((m) => m.isPending);

  return (
    <section aria-labelledby="usuarios" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="usuarios" className="text-xl font-semibold">
            Usuários
          </h1>
          <p className="text-sm text-muted">
            Quem entra no sistema e o que cada pessoa pode fazer.
          </p>
        </div>
        <Link to="/usuarios/novo" className={primaryButtonClass}>
          Novo usuário
        </Link>
      </div>

      {reset && (
        <TemporaryPasswordNotice
          email={reset.email}
          password={reset.password}
          onDone={() => setReset(null)}
        />
      )}
      {error && <ErrorAlert>{error}</ErrorAlert>}

      {users.isPending && (
        <p role="status" className="text-sm text-muted">
          Carregando usuários…
        </p>
      )}
      {users.isError && (
        <div className={`${cardClass} space-y-3`}>
          <ErrorAlert>{messageOf(users.error)}</ErrorAlert>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => void users.refetch()}
          >
            Tentar de novo
          </button>
        </div>
      )}

      <ul className="space-y-3">
        {users.data?.map((user) => (
          <UserItem
            key={user.id}
            user={user}
            isMe={user.id === myId}
            roles={roles.data ?? []}
            congregations={(congregations.data ?? []).filter(
              (c) => c.status === 'ACTIVE',
            )}
            congregationName={congregationName}
            busy={busy}
            onToggle={() => toggle(user)}
            onReset={() => resetPassword(user)}
            onRevoke={(role) => revoke(user, role)}
            onLink={(memberId, done) => link(user, memberId, done)}
            onAssign={(form, done) => {
              setError(null);
              mutations.assignRole.mutate(
                {
                  id: user.id,
                  request: toAssignmentRequest(form, roles.data ?? []),
                },
                { onSuccess: done, onError: (e) => setError(messageOf(e)) },
              );
            }}
          />
        ))}
      </ul>

      {confirming && (
        <ConfirmDialog
          open
          title={confirming.title}
          confirmLabel={confirming.confirmLabel}
          tone="danger"
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            confirming.run();
            setConfirming(null);
          }}
        >
          <p>{confirming.text}</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function UserItem({
  user,
  isMe,
  roles,
  congregations,
  congregationName,
  busy,
  onToggle,
  onReset,
  onRevoke,
  onLink,
  onAssign,
}: {
  user: UserSummary;
  isMe: boolean;
  roles: Role[];
  congregations: { id: string; name: string }[];
  congregationName: (id: string) => string;
  busy: boolean;
  onToggle: () => void;
  onReset: () => void;
  onRevoke: (role: UserSummary['roles'][number]) => void;
  /** `null` = desligar (ADR 0026). */
  onLink: (memberId: string | null, done?: () => void) => void;
  onAssign: (
    form: { roleId: string; congregationId: string },
    done: () => void,
  ) => void;
}) {
  const [assigning, setAssigning] = useState(false);
  const [linking, setLinking] = useState(false);
  const [roleId, setRoleId] = useState('');
  const [congregationId, setCongregationId] = useState('');
  const disabled = user.status === 'DISABLED';
  const chosen = roles.find((r) => r.id === roleId);
  const canChooseScope = chosen !== undefined && !isWholeChurchOnly(chosen);
  const canAssign = roleId !== '';

  return (
    <li className={cardClass}>
      <div className="flex flex-wrap items-center gap-2">
        <Avatar
          userId={user.id}
          photoId={user.photoId}
          name={displayName(user)}
          className="size-9 bg-brand text-sm font-semibold text-gold"
        />
        <h2 className="font-semibold break-all">{displayName(user)}</h2>
        {isMe && <Badge tone="info">Você</Badge>}
        <Badge tone={disabled ? 'neutral' : 'done'}>
          {STATUS_LABELS[user.status]}
        </Badge>
      </div>
      <p className="mt-1 text-sm text-muted">
        {user.name !== null && (
          <span className="break-all">{user.email} · </span>
        )}
        Último acesso: {formatLastLogin(user.lastLoginAt)}
      </p>
      <p className="mt-1 text-sm">
        {user.memberId ? (
          <>
            Ficha de membro:{' '}
            <Link
              to={`/membros/${user.memberId}`}
              className="inline-flex min-h-11 items-center font-medium underline"
            >
              ver a ficha
            </Link>
          </>
        ) : (
          <span className="text-muted">Sem ficha de membro ligada.</span>
        )}
      </p>

      {user.roles.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nenhum papel atribuído.</p>
      ) : (
        <ul
          className="mt-3 space-y-2"
          aria-label={`Papéis de ${displayName(user)}`}
        >
          {user.roles.map((role) => (
            <li
              key={`${role.roleId}:${role.congregationId ?? ''}`}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span className="font-medium">
                {describeAssignment(role, congregationName)}
              </span>
              <button
                type="button"
                className={smallButtonClass}
                disabled={busy}
                onClick={() => onRevoke(role)}
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}

      <ActionSheet
        title={displayName(user)}
        className="mt-4 flex flex-wrap gap-2"
      >
        <button
          type="button"
          className={smallButtonClass}
          onClick={() => setAssigning(!assigning)}
        >
          {assigning ? 'Cancelar' : 'Atribuir papel'}
        </button>
        <button
          type="button"
          className={smallButtonClass}
          disabled={busy}
          onClick={onReset}
        >
          Redefinir senha
        </button>
        <button
          type="button"
          className={smallButtonClass}
          disabled={busy}
          onClick={onToggle}
        >
          {disabled ? 'Reativar' : 'Desativar'}
        </button>
        {user.memberId ? (
          <button
            type="button"
            className={smallButtonClass}
            disabled={busy}
            onClick={() => onLink(null)}
          >
            Desligar da ficha
          </button>
        ) : (
          <button
            type="button"
            className={smallButtonClass}
            onClick={() => setLinking(!linking)}
          >
            {linking ? 'Cancelar' : 'Ligar a um membro'}
          </button>
        )}
      </ActionSheet>

      {linking && !user.memberId && (
        <div className="mt-4 rounded-lg border border-hairline p-3">
          <MemberPick
            id={`ficha-${user.id}`}
            member={null}
            onChange={(picked) => {
              if (picked) onLink(picked.id, () => setLinking(false));
            }}
          />
        </div>
      )}

      {assigning && (
        <form
          className="mt-4 grid gap-3 rounded-lg border border-hairline p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canAssign) return;
            onAssign({ roleId, congregationId }, () => {
              setAssigning(false);
              setRoleId('');
              setCongregationId('');
            });
          }}
        >
          <Field id={`papel-${user.id}`} label="Papel">
            {(props) => (
              <select
                {...props}
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className={fieldClass}
              >
                <option value="">Escolher</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {canChooseScope ? (
            <Field id={`cong-${user.id}`} label="Onde o papel vale">
              {(props) => (
                <select
                  {...props}
                  value={congregationId}
                  onChange={(e) => setCongregationId(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">A igreja toda</option>
                  {congregations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ) : (
            <p className="text-sm text-muted">
              {chosen ? 'Vale para a igreja toda.' : ''}
            </p>
          )}
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={busy || !canAssign}
          >
            Atribuir
          </button>
        </form>
      )}
    </li>
  );
}
