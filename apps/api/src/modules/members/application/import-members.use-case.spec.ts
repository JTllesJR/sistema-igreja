import { describe, expect, it } from 'vitest';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import {
  CongregationUnavailableError,
  ImportHasErrorsError,
  MemberAccessDeniedError,
} from '../domain/errors.js';
import { congId, orgId } from '../domain/testing/fixtures.js';
import type { ImportMemberRow } from './import-members.use-case.js';
import {
  FakeMemberAccess,
  aMembersBed,
  everything,
} from './testing/test-bed.js';

const row = (line: number, fields: Partial<ImportMemberRow> = {}) => ({
  line,
  fullName: `Pessoa ${line}`,
  ...fields,
});

const command = (rows: ImportMemberRow[], congregation = 1) => ({
  congregationId: congId(congregation),
  rows,
});

const sorted = <T extends { line: number }>(rows: T[]) =>
  [...rows].sort((a, b) => a.line - b.line);

describe('ImportMembersUseCase (ADR 0031)', () => {
  describe('acesso', () => {
    it('sem escrever na congregação: negado, nada é lido nem gravado', async () => {
      const bed = aMembersBed();
      const access = new FakeMemberAccess({ read: 'ALL', write: [congId(2)] });

      const error = await rejectionOf(() =>
        bed.importMembers.preview(bed.context, access, command([row(2)])),
      );

      expect(error).toBeInstanceOf(MemberAccessDeniedError);
    });

    it('escreve mas não LÊ a congregação: negado (a prévia revela quem já existe)', async () => {
      const bed = aMembersBed();
      const access = new FakeMemberAccess({
        read: [congId(2)],
        write: [congId(1)],
      });

      const error = await rejectionOf(() =>
        bed.importMembers.execute(bed.context, access, command([row(2)])),
      );

      expect(error).toBeInstanceOf(MemberAccessDeniedError);
    });

    it('congregação desativada não recebe importação', async () => {
      const bed = aMembersBed();

      const error = await rejectionOf(() =>
        bed.importMembers.preview(
          bed.context,
          everything(),
          command([row(2)], 4),
        ),
      );

      expect(error).toBeInstanceOf(CongregationUnavailableError);
    });
  });

  describe('prévia: é uma leitura (revela quem já existe), então é auditada', () => {
    it('registra a consulta ANTES de devolver, só com contagens', async () => {
      const bed = aMembersBed();
      await bed.seed('Ana Souza');

      await bed.importMembers.preview(
        bed.context,
        everything(),
        command([row(2, { fullName: 'Ana Souza' }), row(3)]),
      );

      expect(bed.audit.entries).toEqual([
        expect.objectContaining({
          action: 'member.import_previewed',
          entity: 'congregation',
          entityId: congId(1),
          metadata: { rows: 2, duplicates: 1 },
        }),
      ]);
    });

    it('FALHA FECHADA: se a trilha não grava, a prévia não sai', async () => {
      const bed = aMembersBed();
      bed.audit.failWith = new Error('trilha fora do ar');

      const error = await rejectionOf(() =>
        bed.importMembers.preview(bed.context, everything(), command([row(2)])),
      );

      expect(error).toEqual(new Error('trilha fora do ar'));
    });
  });

  describe('prévia', () => {
    it('linha válida sai sem erros; inválida traz o campo e a MESMA mensagem do cadastro manual', async () => {
      const bed = aMembersBed();

      const report = await bed.importMembers.preview(
        bed.context,
        everything(),
        command([row(2), row(3, { phone: '123' })]),
      );

      expect(sorted(report.rows)).toEqual([
        { line: 2, errors: [] },
        {
          line: 3,
          errors: [{ field: 'phone', message: expect.stringContaining('DDD') }],
        },
      ]);
      expect(
        await bed.repository.search(orgId(1), everyMember()),
      ).toMatchObject({ total: 0 });
    });

    it('situação ou cargo desconhecidos viram erro da linha', async () => {
      const bed = aMembersBed();

      const report = await bed.importMembers.preview(
        bed.context,
        everything(),
        command([row(2, { status: 'Xyz', position: 'Bispo' })]),
      );

      expect(report.rows[0]!.errors.map((e) => e.field)).toEqual(['status']);
    });

    it('duplicado de quem já está na congregação (mesmo nome e nascimento)', async () => {
      const bed = aMembersBed();
      await bed.register.execute(bed.context, everything(), {
        congregationId: congId(1),
        fullName: 'João Silva',
        birthDate: '1980-02-01',
      });

      const report = await bed.importMembers.preview(
        bed.context,
        everything(),
        command([
          row(2, { fullName: 'Joao silva', birthDate: '1980-02-01' }),
          row(3, { fullName: 'João Silva', birthDate: '1990-03-03' }),
        ]),
      );

      expect(sorted(report.rows)).toEqual([
        {
          line: 2,
          errors: [
            {
              field: 'fullName',
              message: expect.stringContaining('Já existe'),
            },
          ],
        },
        { line: 3, errors: [] },
      ]);
    });

    it('quem está em OUTRA congregação não conta como duplicado', async () => {
      const bed = aMembersBed();
      await bed.seed('João Silva', 2);

      const report = await bed.importMembers.preview(
        bed.context,
        everything(),
        command([row(2, { fullName: 'João Silva' })]),
      );

      expect(report.rows[0]!.errors).toEqual([]);
    });

    it('a mesma pessoa duas vezes na planilha: a segunda linha é recusada e aponta a primeira', async () => {
      const bed = aMembersBed();

      const report = await bed.importMembers.preview(
        bed.context,
        everything(),
        command([
          row(2, { fullName: 'Ana Souza', email: 'ana@x.com' }),
          row(5, { fullName: 'ANA SOUZA', email: 'ana@x.com' }),
        ]),
      );

      expect(sorted(report.rows)).toEqual([
        { line: 2, errors: [] },
        {
          line: 5,
          errors: [
            { field: 'fullName', message: expect.stringContaining('linha 2') },
          ],
        },
      ]);
    });
  });

  describe('importar (tudo ou nada)', () => {
    it('com qualquer erro não grava NENHUM membro e devolve o relatório', async () => {
      const bed = aMembersBed();

      const error = await rejectionOf(() =>
        bed.importMembers.execute(
          bed.context,
          everything(),
          command([row(2), row(3, { phone: '123' })]),
        ),
      );

      expect(error).toBeInstanceOf(ImportHasErrorsError);
      expect((error as ImportHasErrorsError).rows).toHaveLength(2);
      expect((await bed.repository.search(orgId(1), everyMember())).total).toBe(
        0,
      );
      expect(bed.audit.entries).toEqual([]);
    });

    it('revalida ao gravar: se o membro foi cadastrado depois da prévia, recusa', async () => {
      const bed = aMembersBed();
      const rows = [row(2, { fullName: 'Ana Souza' })];
      expect(
        (
          await bed.importMembers.preview(
            bed.context,
            everything(),
            command(rows),
          )
        ).rows[0]!.errors,
      ).toEqual([]);
      await bed.seed('Ana Souza');

      const error = await rejectionOf(() =>
        bed.importMembers.execute(bed.context, everything(), command(rows)),
      );

      expect(error).toBeInstanceOf(ImportHasErrorsError);
    });

    it('sem erros grava todos e audita cada um e o lote, SEM dado pessoal na trilha', async () => {
      const bed = aMembersBed();

      const result = await bed.importMembers.execute(
        bed.context,
        everything(),
        command([
          row(2, {
            fullName: 'Ana Souza',
            email: 'ana@x.com',
            birthDate: '1980-02-01',
            phone: '(81) 99999-8888',
          }),
          row(3, { fullName: 'Bruno Lima', position: 'DEACON' }),
        ]),
      );

      expect(result).toEqual({ imported: 2 });
      const page = await bed.repository.search(orgId(1), everyMember());
      expect(page.items.map((m) => m.fullName)).toEqual([
        'Ana Souza',
        'Bruno Lima',
      ]);
      expect(bed.audit.entries.map((e) => e.action)).toEqual([
        'member.registered',
        'member.registered',
        'member.imported',
      ]);
      expect(bed.audit.entries[2]).toMatchObject({
        entity: 'congregation',
        entityId: congId(1),
        metadata: { count: 2 },
      });
      expect(bed.audit.entries[0]!.metadata).toEqual({
        congregationId: congId(1),
        source: 'import',
      });
      const trail = JSON.stringify(bed.audit.entries);
      for (const personal of ['Ana', 'ana@x.com', '1980', '99999']) {
        expect(trail).not.toContain(personal);
      }
    });
  });
});

function everyMember() {
  return {
    congregationIds: null,
    term: null,
    status: null,
    limit: 100,
    offset: 0,
  };
}
