import type { PermissionDefinition } from '@igreja/contracts';
import type { FieldErrors } from '../congregations/form';

/*
 * Regras de TELA do editor de papéis (ADR 0019): agrupar o catálogo, validar e montar o pedido. A API repete tudo (nome de
 * 2 a 60 caracteres, ao menos uma permissão, só permissões do catálogo, nunca `*` nem gerir acessos).
 */

/** Nome do módulo de cada permissão (o texto antes de `:`), para agrupar as caixas de seleção. */
const MODULE_LABELS: Readonly<Record<string, string>> = {
  finance: 'Financeiro',
  members: 'Membros',
  organization: 'Igreja e congregações',
  audit: 'Trilha de auditoria',
  access: 'Acessos',
};

export interface PermissionGroup {
  module: string;
  label: string;
  items: PermissionDefinition[];
}

/** O catálogo em grupos por módulo, na ordem em que o catálogo os traz. */
export function groupPermissions(
  catalog: readonly PermissionDefinition[],
): PermissionGroup[] {
  const groups = new Map<string, PermissionGroup>();
  for (const item of catalog) {
    const module = item.key.split(':')[0] ?? item.key;
    let group = groups.get(module);
    if (!group) {
      group = { module, label: MODULE_LABELS[module] ?? module, items: [] };
      groups.set(module, group);
    }
    group.items.push(item);
  }
  return [...groups.values()];
}

/** Como mostrar uma permissão de um papel: a descrição do catálogo; `*` é o curinga do Administrador. */
export function describePermission(
  key: string,
  catalog: readonly PermissionDefinition[],
): string {
  if (key === '*') return 'Tudo (o curinga do Administrador)';
  return catalog.find((p) => p.key === key)?.description ?? key;
}

export interface RoleForm {
  name: string;
  permissions: string[];
}

/** Marca ou desmarca uma permissão, mantendo a lista em ordem (como a API devolve). */
export function togglePermission(
  permissions: readonly string[],
  key: string,
): string[] {
  const next = permissions.includes(key)
    ? permissions.filter((p) => p !== key)
    : [...permissions, key];
  return next.sort((a, b) => a.localeCompare(b));
}

export function validateRoleForm(form: RoleForm): FieldErrors {
  const errors: FieldErrors = {};
  const name = form.name.trim();
  if (name.length < 2 || name.length > 60) {
    errors['name'] = 'Use de 2 a 60 caracteres.';
  }
  if (form.permissions.length === 0) {
    errors['permissions'] = 'Marque pelo menos uma permissão.';
  }
  return errors;
}

/** Só chame depois de `validateRoleForm` sem erros. */
export const toRoleRequest = (form: RoleForm) => ({
  name: form.name.trim(),
  permissions: form.permissions,
});
