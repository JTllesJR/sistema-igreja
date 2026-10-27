import type { PermissionDefinition, Role } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../auth/http';
import { describeApiError, type FieldErrors } from '../congregations/form';
import {
  describePermission,
  groupPermissions,
  togglePermission,
  toRoleRequest,
  validateRoleForm,
  type RoleForm,
} from '../roles/logic';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  dangerOutlineButtonClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';
import {
  usePermissionCatalog,
  useRoleMutations,
  useRoles,
} from '../users/queries';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** `/papeis/novo` cria; `/papeis/:id` altera um personalizado ou mostra um padrão (que não se altera). */
export function PapelFormPage() {
  const { id } = useParams();
  const roles = useRoles();
  const catalog = usePermissionCatalog();

  if (roles.isPending || catalog.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando…
      </p>
    );
  }
  if (roles.isError || catalog.isError) {
    return <ErrorAlert>{errorText(roles.error ?? catalog.error)}</ErrorAlert>;
  }
  if (id === undefined) return <RoleEditor catalog={catalog.data} />;

  const role = roles.data.find((r) => r.id === id);
  if (!role) {
    return (
      <section className={`${cardClass} space-y-3`}>
        <ErrorAlert>Papel não encontrado.</ErrorAlert>
        <Link to="/papeis" className={secondaryButtonClass}>
          Voltar para os papéis
        </Link>
      </section>
    );
  }
  return role.isSystem ? (
    <SystemRole role={role} catalog={catalog.data} />
  ) : (
    <RoleEditor key={role.id} role={role} catalog={catalog.data} />
  );
}

function SystemRole({
  role,
  catalog,
}: {
  role: Role;
  catalog: PermissionDefinition[];
}) {
  return (
    <section
      aria-labelledby="titulo-papel"
      className={`${cardClass} max-w-2xl space-y-4 sm:p-6`}
    >
      <h1
        id="titulo-papel"
        className="flex flex-wrap items-center gap-2 text-xl font-semibold"
      >
        {role.name} <Badge>Papel padrão</Badge>
      </h1>
      <Notice>
        Papel padrão: não se altera nem se exclui. Para outra combinação, crie
        um papel personalizado.
      </Notice>
      <h2 className="font-semibold">O que este papel deixa fazer</h2>
      <ul
        aria-label="Permissões do papel"
        className="list-disc space-y-1 pl-5 text-sm"
      >
        {role.permissions.map((key) => (
          <li key={key}>{describePermission(key, catalog)}</li>
        ))}
      </ul>
      <Link to="/papeis" className={secondaryButtonClass}>
        Voltar
      </Link>
    </section>
  );
}

function RoleEditor({
  role,
  catalog,
}: {
  role?: Role;
  catalog: PermissionDefinition[];
}) {
  const navigate = useNavigate();
  const mutations = useRoleMutations();
  const [form, setForm] = useState<RoleForm>({
    name: role?.name ?? '',
    permissions: role?.permissions ?? [],
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const editing = role !== undefined;
  const pending = mutations.create.isPending || mutations.update.isPending;

  function submit(event: FormEvent) {
    event.preventDefault();
    setSummary(null);
    const found = validateRoleForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setSummary('Corrija os campos destacados e tente de novo.');
      return;
    }
    const options = {
      onSuccess: () =>
        void navigate('/papeis', {
          state: { notice: editing ? 'Papel alterado.' : 'Papel criado.' },
        }),
      onError: (error: unknown) => {
        if (!(error instanceof ApiError)) return setSummary(errorText(error));
        const described = describeApiError(error);
        setErrors(described.fields);
        setSummary(described.summary);
      },
    };
    if (editing) {
      mutations.update.mutate(
        { id: role.id, request: toRoleRequest(form) },
        options,
      );
    } else {
      mutations.create.mutate(toRoleRequest(form), options);
    }
  }

  return (
    <section
      aria-labelledby="titulo-papel"
      className={`${cardClass} max-w-2xl sm:p-6`}
    >
      <h1 id="titulo-papel" className="text-xl font-semibold">
        {editing ? 'Alterar papel' : 'Novo papel'}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {editing
          ? 'A mudança vale na hora para todos que têm este papel.'
          : 'Dê um nome e marque o que o papel deixa fazer.'}
      </p>

      <form onSubmit={submit} noValidate className="mt-5 space-y-5">
        {summary && <ErrorAlert>{summary}</ErrorAlert>}
        <Field id="papel-nome" label="Nome do papel" error={errors['name']}>
          {(props) => (
            <input
              {...props}
              value={form.name}
              maxLength={60}
              autoComplete="off"
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className={fieldClass}
            />
          )}
        </Field>

        <fieldset
          aria-describedby={
            errors['permissions'] ? 'papel-permissoes-erro' : undefined
          }
          className="space-y-4"
        >
          <legend className="font-semibold">Permissões</legend>
          {errors['permissions'] && (
            <p id="papel-permissoes-erro" className="text-sm text-alert-ink">
              {errors['permissions']}
            </p>
          )}
          {groupPermissions(catalog).map((group) => (
            <fieldset key={group.module} className="space-y-2">
              <legend className="text-sm font-semibold text-soft-ink">
                {group.label}
              </legend>
              {group.items.map((item) => (
                <label
                  key={item.key}
                  className="flex min-h-11 items-start gap-3 text-sm"
                >
                  <input
                    type="checkbox"
                    value={item.key}
                    checked={form.permissions.includes(item.key)}
                    onChange={() =>
                      setForm((f) => ({
                        ...f,
                        permissions: togglePermission(f.permissions, item.key),
                      }))
                    }
                    className="mt-0.5 size-4 flex-none"
                  />
                  <span>{item.description}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </fieldset>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={pending}
            className={primaryButtonClass}
          >
            {pending
              ? 'Salvando…'
              : editing
                ? 'Salvar alterações'
                : 'Criar papel'}
          </button>
          <Link to="/papeis" className={secondaryButtonClass}>
            Voltar
          </Link>
          {editing && (
            <button
              type="button"
              className={dangerOutlineButtonClass}
              onClick={() => {
                setDeleteError(null);
                setDeleting(true);
              }}
            >
              Excluir papel
            </button>
          )}
        </div>
      </form>

      {deleting && role && (
        <ConfirmDialog
          open
          title="Excluir o papel?"
          confirmLabel="Excluir"
          tone="danger"
          pending={mutations.remove.isPending}
          onClose={() => setDeleting(false)}
          onConfirm={() =>
            mutations.remove.mutate(role.id, {
              onSuccess: () =>
                void navigate('/papeis', {
                  state: { notice: 'Papel excluído.' },
                }),
              onError: (e) => setDeleteError(errorText(e)),
            })
          }
        >
          {deleteError && <ErrorAlert>{deleteError}</ErrorAlert>}
          <p>
            "{role.name}" deixa de existir. Só é possível excluir um papel que
            ninguém tem: tire-o das pessoas antes, na tela de usuários.
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
