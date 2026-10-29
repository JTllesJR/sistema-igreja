import { describe, expect, it } from 'vitest';
import type { RequestContext } from '../../../shared/application/request-context.js';
import {
  ActorId,
  type CongregationId,
} from '../../../shared/domain/identifiers.js';
import { InMemoryAuditLog } from '../../../shared/testing/in-memory-audit-log.js';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import { SequentialIdGenerator } from '../../../shared/testing/sequential-id-generator.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import {
  ClassNotFoundError,
  CongregationUnavailableError,
  MemberUnavailableError,
  StudentNotFoundError,
  SundaySchoolAccessDeniedError,
  TermOverlapError,
} from '../domain/errors.js';
import { congId, memberRef, orgId } from '../domain/testing/fixtures.js';
import {
  InMemoryClassRepository,
  InMemoryStudentRepository,
  InMemoryTermRepository,
} from '../domain/testing/in-memory-sunday-school.repositories.js';
import type { MemberInfo, SundaySchoolAccess } from './ports.js';
import {
  AnonymizeStudentUseCase,
  CreateClassUseCase,
  CreateStudentUseCase,
  EndTermUseCase,
  ListClassesUseCase,
  ListStudentsUseCase,
  ListTermsUseCase,
  MoveStudentUseCase,
  SearchMembersUseCase,
  StartTermUseCase,
  UpdateClassUseCase,
  UpdateGuestUseCase,
} from './sunday-school.use-cases.js';

const context: RequestContext = {
  organizationId: orgId(1),
  actorId: ActorId.of(uuidFor(900)),
};

/** `read` e `write`: as congregações (ou `null` = a igreja toda). */
const access = (
  read: CongregationId[] | null,
  write: CongregationId[] | null = read,
): SundaySchoolAccess => ({
  readableCongregations: () => read,
  canRead: (c) => read === null || read.includes(c),
  canWrite: (c) => write === null || write.includes(c),
  canClose: (c) => write === null || write.includes(c),
  canReadCash: (c) => read === null || read.includes(c),
});
const everything = access(null);
const sedeOnly = access([congId(1)]);
const readOnly = access(null, []);

/** Membros 1 a 3 na congregação 1; o 4, na 2. */
const MEMBERS: MemberInfo[] = [
  { id: memberRef(1), fullName: 'Ana Souza', congregationId: congId(1) },
  { id: memberRef(2), fullName: 'Bruno Lima', congregationId: congId(1) },
  { id: memberRef(3), fullName: 'Carla Dias', congregationId: congId(1) },
  { id: memberRef(4), fullName: 'Davi Norte', congregationId: congId(2) },
];

function bed() {
  const classes = new InMemoryClassRepository();
  const students = new InMemoryStudentRepository();
  const terms = new InMemoryTermRepository();
  const audit = new InMemoryAuditLog();
  const ids = new SequentialIdGenerator(100);
  // Congregações 1 e 2 ativas; a 3 inativa.
  const directory = {
    statusOf: (_: unknown, id: CongregationId) =>
      Promise.resolve(
        id === congId(1) || id === congId(2)
          ? ('ACTIVE' as const)
          : id === congId(3)
            ? ('INACTIVE' as const)
            : null,
      ),
  };
  const members = {
    findMany: (_: unknown, wanted: readonly string[]) =>
      Promise.resolve(MEMBERS.filter((m) => wanted.includes(m.id))),
    search: (
      _: unknown,
      criteria: {
        congregationIds: readonly CongregationId[] | null;
        term: string | null;
      },
    ) =>
      Promise.resolve(
        MEMBERS.filter(
          (m) =>
            (criteria.congregationIds === null ||
              criteria.congregationIds.includes(m.congregationId)) &&
            m.fullName
              .toLowerCase()
              .includes((criteria.term ?? '').toLowerCase()),
        ),
      ),
  };
  return {
    classes,
    students,
    terms,
    audit,
    createClass: new CreateClassUseCase(classes, directory, ids, audit),
    updateClass: new UpdateClassUseCase(classes, audit),
    listClasses: new ListClassesUseCase(classes),
    createStudent: new CreateStudentUseCase(
      students,
      classes,
      directory,
      members,
      ids,
      audit,
    ),
    listStudents: new ListStudentsUseCase(students, members, audit),
    updateGuest: new UpdateGuestUseCase(students, audit),
    move: new MoveStudentUseCase(students, classes, audit),
    anonymize: new AnonymizeStudentUseCase(students, audit),
    search: new SearchMembersUseCase(members, audit),
    startTerm: new StartTermUseCase(
      terms,
      classes,
      directory,
      members,
      ids,
      audit,
    ),
    endTerm: new EndTermUseCase(terms, audit),
    listTerms: new ListTermsUseCase(terms, members, audit),
  };
}

async function withClasses() {
  const b = bed();
  const adultos = await b.createClass.execute(context, everything, {
    congregationId: congId(1),
    name: 'Adultos',
  });
  const jovens = await b.createClass.execute(context, everything, {
    congregationId: congId(1),
    name: 'Jovens',
  });
  const norte = await b.createClass.execute(context, everything, {
    congregationId: congId(2),
    name: 'Adultos',
  });
  return { ...b, adultos, jovens, norte };
}

const guest = (classId: string) => ({
  congregationId: congId(1),
  classId,
  from: '2026-02-01',
  memberId: null,
  name: 'Visitante Teste',
  phone: '(81) 99999-8888',
});

describe('classes', () => {
  it('cadastra só onde escreve e em congregação ativa; a lista respeita o escopo', async () => {
    const b = await withClasses();
    expect(
      await rejectionOf(() =>
        b.createClass.execute(context, sedeOnly, {
          congregationId: congId(2),
          name: 'Jovens',
        }),
      ),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
    expect(
      await rejectionOf(() =>
        b.createClass.execute(context, everything, {
          congregationId: congId(3),
          name: 'Jovens',
        }),
      ),
    ).toBeInstanceOf(CongregationUnavailableError);

    const sede = await b.listClasses.execute(context, sedeOnly, {});
    expect(sede.map((c) => c.name)).toEqual(['Adultos', 'Jovens']);
    expect(
      await b.listClasses.execute(context, sedeOnly, {
        congregationId: congId(2),
      }),
    ).toEqual([]);
    expect(
      (await b.listClasses.execute(context, readOnly, {})).every(
        (c) => !c.canEdit,
      ),
    ).toBe(true);
    expect(b.audit.entries.map((e) => e.action)).toEqual([
      'sunday_school.class_created',
      'sunday_school.class_created',
      'sunday_school.class_created',
    ]);
  });

  it('arquiva; quem só lê não altera; de outra congregação é "não existe"', async () => {
    const b = await withClasses();
    await b.updateClass.execute(context, everything, b.jovens.id, {
      name: 'Jovens',
      active: false,
    });
    expect(
      (await b.listClasses.execute(context, everything, {})).find(
        (c) => c.id === b.jovens.id,
      )?.active,
    ).toBe(false);
    expect(
      await rejectionOf(() =>
        b.updateClass.execute(context, readOnly, b.adultos.id, {
          name: 'X',
          active: true,
        }),
      ),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
    expect(
      await rejectionOf(() =>
        b.updateClass.execute(context, sedeOnly, b.norte.id, {
          name: 'X',
          active: true,
        }),
      ),
    ).toBeInstanceOf(ClassNotFoundError);
  });
});

describe('alunos', () => {
  it('membro e não membro; o nome do membro vem do cadastro e a leitura vai para a trilha sem nomes', async () => {
    const b = await withClasses();
    await b.createStudent.execute(context, everything, {
      ...guest(b.adultos.id),
      memberId: memberRef(2),
      name: null,
      phone: null,
    });
    await b.createStudent.execute(context, everything, guest(b.jovens.id));
    b.audit.entries.length = 0;

    const list = await b.listStudents.execute(context, everything, {});
    expect(list.map((s) => [s.kind, s.name, s.phone])).toEqual([
      ['MEMBER', 'Bruno Lima', null],
      ['GUEST', 'Visitante Teste', '81999998888'],
    ]);
    expect(b.audit.entries.map((e) => e.action)).toEqual([
      'sunday_school.member_names_viewed',
      'sunday_school.students_listed',
    ]);
    expect(JSON.stringify(b.audit.entries)).not.toMatch(/Bruno|Visitante|8199/);

    const jovens = await b.listStudents.execute(context, everything, {
      classId: b.jovens.id,
    });
    expect(jovens.map((s) => s.name)).toEqual(['Visitante Teste']);
  });

  it('membro de outra congregação, classe de outra congregação ou arquivada: recusado', async () => {
    const b = await withClasses();
    expect(
      await rejectionOf(() =>
        b.createStudent.execute(context, everything, {
          ...guest(b.adultos.id),
          memberId: memberRef(4),
        }),
      ),
    ).toBeInstanceOf(MemberUnavailableError);
    expect(
      await rejectionOf(() =>
        b.createStudent.execute(context, everything, guest(b.norte.id)),
      ),
    ).toBeInstanceOf(ClassNotFoundError);
    await b.updateClass.execute(context, everything, b.jovens.id, {
      name: 'Jovens',
      active: false,
    });
    expect(
      await rejectionOf(() =>
        b.createStudent.execute(context, everything, guest(b.jovens.id)),
      ),
    ).toBeInstanceOf(ClassNotFoundError);
  });

  it('muda de classe, sai, corrige o nome e anonimiza; fora do escopo é "não existe"', async () => {
    const b = await withClasses();
    const { id } = await b.createStudent.execute(
      context,
      everything,
      guest(b.adultos.id),
    );
    await b.move.execute(context, everything, id, {
      classId: b.jovens.id,
      date: '2026-06-07',
    });
    await b.updateGuest.execute(context, everything, id, {
      name: 'Visitante Corrigido',
      phone: null,
    });
    let [student] = await b.listStudents.execute(context, everything, {});
    expect(student).toMatchObject({
      name: 'Visitante Corrigido',
      phone: null,
      classId: b.jovens.id,
    });
    expect(student?.enrollments).toEqual([
      { classId: b.adultos.id, from: '2026-02-01', until: '2026-06-06' },
      { classId: b.jovens.id, from: '2026-06-07', until: null },
    ]);

    await b.move.execute(context, everything, id, {
      classId: null,
      date: '2026-11-29',
    });
    await b.anonymize.execute(context, everything, id);
    [student] = await b.listStudents.execute(context, everything, {});
    expect(student).toMatchObject({ name: 'Aluno removido', classId: null });

    expect(
      await rejectionOf(() =>
        b.anonymize.execute(context, access([congId(2)]), id),
      ),
    ).toBeInstanceOf(StudentNotFoundError);
    expect(
      await rejectionOf(() =>
        b.updateGuest.execute(context, readOnly, id, {
          name: 'X',
          phone: null,
        }),
      ),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
  });

  it('a busca de membros é só da congregação em que se escreve, e registrada', async () => {
    const b = bed();
    expect(
      await b.search
        .execute(context, everything, {
          congregationId: congId(1),
          search: 'a',
        })
        .catch((e: unknown) => e),
    ).toMatchObject({ field: 'search' });
    const found = await b.search.execute(context, everything, {
      congregationId: congId(1),
      search: 'dias',
    });
    expect(found.map((m) => m.fullName)).toEqual(['Carla Dias']);
    expect(
      await rejectionOf(() =>
        b.search.execute(context, readOnly, {
          congregationId: congId(1),
          search: 'ana',
        }),
      ),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
    expect(b.audit.entries.map((e) => e.action)).toEqual([
      'sunday_school.members_searched',
    ]);
  });
});

describe('mandatos', () => {
  it('abre e encerra; trocar o superintendente exige encerrar o anterior', async () => {
    const b = await withClasses();
    const first = await b.startTerm.execute(context, everything, {
      congregationId: congId(1),
      role: 'SUPERINTENDENT_1',
      memberId: memberRef(1),
      classId: null,
      from: '2026-01-01',
      until: null,
    });
    const next = {
      congregationId: congId(1),
      role: 'SUPERINTENDENT_1' as const,
      memberId: memberRef(2),
      classId: null,
      from: '2026-07-01',
      until: null,
    };
    expect(
      await rejectionOf(() => b.startTerm.execute(context, everything, next)),
    ).toBeInstanceOf(TermOverlapError);

    await b.endTerm.execute(context, everything, first.id, {
      until: '2026-06-30',
    });
    await b.startTerm.execute(context, everything, next);

    const terms = await b.listTerms.execute(context, everything, {});
    expect(terms.map((t) => [t.memberName, t.from, t.until])).toEqual([
      ['Ana Souza', '2026-01-01', '2026-06-30'],
      ['Bruno Lima', '2026-07-01', null],
    ]);
  });

  it('professor de uma classe da congregação; membro de fora é recusado', async () => {
    const b = await withClasses();
    await b.startTerm.execute(context, everything, {
      congregationId: congId(1),
      role: 'TEACHER',
      memberId: memberRef(3),
      classId: b.adultos.id,
      from: '2026-01-01',
      until: null,
    });
    expect(
      await rejectionOf(() =>
        b.startTerm.execute(context, everything, {
          congregationId: congId(1),
          role: 'TEACHER',
          memberId: memberRef(4),
          classId: b.adultos.id,
          from: '2026-01-01',
          until: null,
        }),
      ),
    ).toBeInstanceOf(MemberUnavailableError);
    expect(
      await rejectionOf(() =>
        b.startTerm.execute(context, everything, {
          congregationId: congId(1),
          role: 'TEACHER',
          memberId: memberRef(2),
          classId: b.norte.id,
          from: '2026-01-01',
          until: null,
        }),
      ),
    ).toBeInstanceOf(ClassNotFoundError);
  });
});
