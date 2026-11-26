import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { Clock } from '../../../shared/application/clock.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { CongregationId } from '../../../shared/domain/identifiers.js';
import {
  type DuplicateKey,
  isProbableDuplicate,
} from '../domain/duplicate-member.js';
import {
  ImportHasErrorsError,
  type ImportRowReport,
  MemberAccessDeniedError,
} from '../domain/errors.js';
import type { Member } from '../domain/member.js';
import type { MemberRepository } from '../domain/member.repository.js';
import type { CongregationDirectory } from './congregation-directory.js';
import type { MemberAccess } from './member-access.js';
import { assertActiveCongregation } from './member-guards.js';
import {
  type RegisterMemberCommand,
  buildMember,
} from './register-member.use-case.js';

/** Uma linha da planilha: os campos do cadastro manual (sem a congregação, que vale para o lote) e o número da linha. */
export interface ImportMemberRow extends Omit<
  RegisterMemberCommand,
  'congregationId'
> {
  line: number;
}

export interface ImportMembersCommand {
  congregationId: string;
  rows: ImportMemberRow[];
}

const DUPLICATE_OF_EXISTING =
  'Já existe um membro com este nome (e mesmo e-mail ou nascimento) nesta congregação.';

const keyOf = (member: Member): DuplicateKey => ({
  nameKey: member.fullName.searchKey,
  email: member.email?.value ?? null,
  birthDate: member.birthDate?.value ?? null,
});

/**
 * Importação de membros por planilha (ADR 0031). Cada linha passa pela MESMA fábrica do cadastro manual (`buildMember`)
 * e pela regra de duplicado do domínio. Tudo ou nada: `execute` só grava se nenhuma linha tiver erro, numa transação.
 */
export class ImportMembersUseCase {
  constructor(
    private readonly repository: MemberRepository,
    private readonly congregations: CongregationDirectory,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  /**
   * Valida sem gravar. É uma LEITURA: "já existe" confirma nome com e-mail ou nascimento de alguém. Por isso é auditada
   * antes de devolver, só com contagens, e falha fechada (ADR 0013).
   */
  async preview(
    context: RequestContext,
    access: MemberAccess,
    command: ImportMembersCommand,
  ): Promise<{ rows: ImportRowReport[] }> {
    const { rows } = await this.#validate(context, access, command);
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'member.import_previewed',
      entity: 'congregation',
      entityId: CongregationId.of(command.congregationId),
      metadata: {
        rows: rows.length,
        duplicates: rows.filter((row) =>
          row.errors.some((error) => error.message === DUPLICATE_OF_EXISTING),
        ).length,
      },
    });
    return { rows };
  }

  /** Valida de novo (a prévia pode estar velha) e grava tudo, ou lança `ImportHasErrorsError` sem gravar nada. */
  async execute(
    context: RequestContext,
    access: MemberAccess,
    command: ImportMembersCommand,
  ): Promise<{ imported: number }> {
    const { rows, members } = await this.#validate(context, access, command);
    if (rows.some((row) => row.errors.length > 0)) {
      throw new ImportHasErrorsError(rows);
    }

    await this.repository.addMany(members);
    const congregationId = CongregationId.of(command.congregationId);
    for (const member of members) {
      await this.audit.record({
        organizationId: context.organizationId,
        actorId: context.actorId,
        action: 'member.registered',
        entity: 'member',
        entityId: member.id,
        metadata: { congregationId, source: 'import' },
      });
    }
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'member.imported',
      entity: 'congregation',
      entityId: congregationId,
      metadata: { count: members.length },
    });
    return { imported: members.length };
  }

  async #validate(
    context: RequestContext,
    access: MemberAccess,
    command: ImportMembersCommand,
  ): Promise<{ rows: ImportRowReport[]; members: Member[] }> {
    const congregationId = CongregationId.of(command.congregationId);
    // Ler também: a prévia revela que alguém com aquele nome já está na congregação.
    if (!access.canWrite(congregationId) || !access.canRead(congregationId)) {
      throw new MemberAccessDeniedError();
    }
    await assertActiveCongregation(this.congregations, context, congregationId);

    const now = this.clock.now();
    const rows: ImportRowReport[] = [];
    const built: { line: number; member: Member }[] = [];
    for (const { line, ...fields } of command.rows) {
      try {
        const member = buildMember(
          { ...fields, congregationId },
          context.organizationId,
          this.ids,
          now,
        );
        built.push({ line, member });
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error;
        rows.push({
          line,
          errors: [{ field: error.field, message: error.message }],
        });
      }
    }

    const existing = await this.repository.findDuplicateCandidates(
      context.organizationId,
      congregationId,
      [...new Set(built.map(({ member }) => member.fullName.searchKey))],
    );
    const accepted: { line: number; key: DuplicateKey }[] = [];
    const members: Member[] = [];
    for (const { line, member } of built) {
      const key = keyOf(member);
      const earlier = accepted.find((other) =>
        isProbableDuplicate(other.key, key),
      );
      const message = existing.some((other) => isProbableDuplicate(other, key))
        ? DUPLICATE_OF_EXISTING
        : earlier
          ? `Repete a linha ${earlier.line} desta planilha.`
          : null;
      rows.push({
        line,
        errors: message ? [{ field: 'fullName', message }] : [],
      });
      if (!message) {
        accepted.push({ line, key });
        members.push(member);
      }
    }
    rows.sort((a, b) => a.line - b.line);
    return { rows, members };
  }
}
