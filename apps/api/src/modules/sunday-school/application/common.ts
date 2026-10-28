import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import {
  ClassNotFoundError,
  CongregationUnavailableError,
  SundaySchoolAccessDeniedError,
} from '../domain/errors.js';
import { ClassId } from '../domain/ids.js';
import type { SchoolClass } from '../domain/school-class.js';
import type { ClassRepository } from '../domain/sunday-school.repositories.js';
import type {
  CongregationDirectory,
  MemberDirectory,
  SundaySchoolAccess,
} from './ports.js';

/** Escopo de leitura, estreitado a uma congregação se pedida (fora do escopo = nada, não um erro que revelaria algo). */
export function readScope(
  access: SundaySchoolAccess,
  congregationId: string | undefined,
): readonly CongregationId[] | null {
  if (congregationId === undefined) return access.readableCongregations();
  const wanted = CongregationId.of(congregationId);
  return access.canRead(wanted) ? [wanted] : [];
}

/** A congregação existe, está ativa e o usuário pode escrever nela. */
export async function writableCongregation(
  directory: CongregationDirectory,
  context: RequestContext,
  access: SundaySchoolAccess,
  raw: string,
): Promise<CongregationId> {
  const congregationId = CongregationId.of(raw);
  if (!access.canWrite(congregationId)) {
    throw new SundaySchoolAccessDeniedError();
  }
  const status = await directory.statusOf(
    context.organizationId,
    congregationId,
  );
  if (status !== 'ACTIVE') throw new CongregationUnavailableError();
  return congregationId;
}

/** Algo da EBD que o usuário vê; senão, "não existe" (o `notFound` do tipo). */
export function visible<T extends { congregationId: CongregationId }>(
  item: T | null,
  access: SundaySchoolAccess,
  notFound: () => Error,
): T {
  if (!item || !access.canRead(item.congregationId)) throw notFound();
  return item;
}

/** Algo da EBD que o usuário pode alterar. */
export function writable<T extends { congregationId: CongregationId }>(
  item: T | null,
  access: SundaySchoolAccess,
  notFound: () => Error,
): T {
  const found = visible(item, access, notFound);
  if (!access.canWrite(found.congregationId)) {
    throw new SundaySchoolAccessDeniedError();
  }
  return found;
}

/** A classe existe, é DESTA congregação e está ativa (matricular ou dar aula numa classe arquivada não faz sentido). */
export async function activeClassOf(
  classes: ClassRepository,
  context: RequestContext,
  congregationId: CongregationId,
  raw: string,
): Promise<SchoolClass> {
  const found = await classes.findById(context.organizationId, ClassId.of(raw));
  if (!found || found.congregationId !== congregationId || !found.active) {
    throw new ClassNotFoundError();
  }
  return found;
}

/**
 * Os nomes dos membros, pela consulta mínima do `members`, com a leitura registrada ANTES de devolver (ADR 0013): se a
 * trilha falha, nada sai. A trilha leva só a contagem, nunca nomes.
 */
export async function memberNames(
  members: MemberDirectory,
  audit: AuditLog,
  context: RequestContext,
  ids: readonly string[],
  action: string,
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const found = await members.findMany(context.organizationId, [
    ...new Set(ids),
  ]);
  await audit.record({
    organizationId: context.organizationId,
    actorId: context.actorId,
    action,
    entity: 'member',
    entityId: null,
    metadata: { returned: found.length },
  });
  return new Map(found.map((m) => [m.id, m.fullName]));
}
