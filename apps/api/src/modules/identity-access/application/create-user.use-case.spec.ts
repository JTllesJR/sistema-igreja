import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { OrganizationId } from '../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import {
  AdministratorScopeError,
  CongregationUnavailableError,
  EmailAlreadyRegisteredError,
  MemberAlreadyLinkedError,
  RoleNotFoundError,
} from '../domain/errors.js';
import { anEmail, memberRef } from '../domain/testing/fixtures.js';
import { CreateUserUseCase } from './create-user.use-case.js';
import {
  CONGREGATION,
  INACTIVE_CONGREGATION,
  ORGANIZATION,
  anAuthBed,
} from './testing/test-bed.js';

async function setup() {
  const bed = await anAuthBed();
  const useCase = new CreateUserUseCase(
    bed.users,
    bed.roles,
    bed.hasher,
    bed.generator,
    bed.organizations,
    bed.ids,
    bed.audit,
  );
  const secretary = await bed.roleNamed('Secretário');
  const create = (
    email = 'maria@igreja.com',
    roleId: string = secretary.id,
    congregationId: string | null = CONGREGATION,
    name = 'Maria da Silva',
  ) =>
    useCase.execute(bed.adminContext, { email, name, roleId, congregationId });
  const createLinked = (email: string, memberId: string) =>
    useCase.execute(bed.adminContext, {
      email,
      name: 'Maria da Silva',
      roleId: secretary.id,
      congregationId: CONGREGATION,
      memberId,
    });
  return { bed, secretary, create, createLinked };
}

describe('CreateUserUseCase (POST /users, ADR 0014)', () => {
  it('já nasce ligado à ficha de membro, se pedido; o mesmo membro não ganha duas contas (ADR 0026)', async () => {
    const { bed, createLinked } = await setup();

    const result = await createLinked('maria@igreja.com', memberRef(1));
    expect(result.user.memberId).toBe(memberRef(1));
    expect(
      (await bed.users.findByEmail(anEmail('maria@igreja.com')))?.memberId,
    ).toBe(memberRef(1));

    await expect(
      createLinked('outra@igreja.com', memberRef(1)),
    ).rejects.toBeInstanceOf(MemberAlreadyLinkedError);
  });

  it('grava o nome e o devolve; nome inválido barra antes de gravar', async () => {
    const { bed, secretary, create } = await setup();

    const result = await create();
    expect(result.user.name).toBe('Maria da Silva');

    await expect(
      create('joao@igreja.com', secretary.id, CONGREGATION, 'J'),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await bed.users.findByEmail(anEmail('joao@igreja.com'))).toBeNull();
  });

  it('cria o usuário ativo, com o papel e o escopo pedidos, e devolve a senha temporária', async () => {
    const { bed, secretary, create } = await setup();

    const result = await create();

    expect(result.user).toMatchObject({
      email: 'maria@igreja.com',
      status: 'ACTIVE',
      lastLoginAt: null,
      roles: [
        {
          roleId: secretary.id,
          roleName: 'Secretário',
          congregationId: CONGREGATION,
        },
      ],
    });
    const stored = (await bed.users.listByOrganization(ORGANIZATION)).find(
      (u) => u.email.value === 'maria@igreja.com',
    );
    expect(stored?.organizationId).toBe(ORGANIZATION);
    expect(stored?.mustChangePassword).toBe(true);
    expect(result.temporaryPassword).toMatch(/^Temp-0001/);
  });

  it('a senha temporária funciona no login, e o login avisa que a troca é obrigatória', async () => {
    const { bed, create } = await setup();

    const { temporaryPassword } = await create();
    const login = await bed.login(temporaryPassword, 'maria@igreja.com');

    expect(login.user.mustChangePassword).toBe(true);
  });

  it('guarda só o hash: a senha em texto não fica no armazenamento', async () => {
    const { bed, create } = await setup();
    const hashesBefore = bed.hasher.hashCalls;

    const { temporaryPassword } = await create();

    expect(bed.hasher.hashCalls).toBe(hashesBefore + 1);
    const users = await bed.users.listByOrganization(ORGANIZATION);
    const stored = users.find((u) => u.email.value === 'maria@igreja.com');
    expect(JSON.stringify(stored?.passwordHash)).not.toContain(
      temporaryPassword,
    );
    expect(stored?.passwordHash.value).not.toContain(temporaryPassword);
  });

  it('cada usuário recebe uma senha diferente', async () => {
    const { create } = await setup();

    const first = await create('a@igreja.com');
    const second = await create('b@igreja.com');

    expect(first.temporaryPassword).not.toBe(second.temporaryPassword);
  });

  it('normaliza o e-mail (espaços e caixa) e recusa e-mail inválido', async () => {
    const { create } = await setup();

    const result = await create('  Maria@Igreja.COM ');
    expect(result.user.email).toBe('maria@igreja.com');

    const error = await create('isto-nao-e-email').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationError);
  });

  it('e-mail já cadastrado é recusado, mesmo com outra caixa ou em outra igreja (único no sistema)', async () => {
    const { bed, create } = await setup();
    await create('maria@igreja.com');
    await bed.addUser('de-fora@outra.com', {
      organizationId: OrganizationId.of(uuidFor(2)),
    });

    await expect(create('MARIA@igreja.com')).rejects.toBeInstanceOf(
      EmailAlreadyRegisteredError,
    );
    await expect(create('de-fora@outra.com')).rejects.toBeInstanceOf(
      EmailAlreadyRegisteredError,
    );
  });

  it('e-mail repetido é recusado ANTES de gastar um hash (que é caro) ou gerar senha', async () => {
    const { bed, create } = await setup();
    await create('maria@igreja.com');
    const hashes = bed.hasher.hashCalls;

    await expect(create('maria@igreja.com')).rejects.toBeInstanceOf(
      EmailAlreadyRegisteredError,
    );

    expect(bed.hasher.hashCalls).toBe(hashes);
  });

  it('as regras de atribuição valem aqui também, e nada é criado quando falham', async () => {
    const { bed, secretary, create } = await setup();
    const before = (await bed.users.listByOrganization(ORGANIZATION)).length;

    await expect(
      create('a@igreja.com', bed.admin.roleId, CONGREGATION),
    ).rejects.toBeInstanceOf(AdministratorScopeError);
    await expect(
      create('b@igreja.com', secretary.id, INACTIVE_CONGREGATION),
    ).rejects.toBeInstanceOf(CongregationUnavailableError);
    await expect(
      create('c@igreja.com', uuidFor(8888), null),
    ).rejects.toBeInstanceOf(RoleNotFoundError);

    expect((await bed.users.listByOrganization(ORGANIZATION)).length).toBe(
      before,
    );
    expect(bed.audit.entries).toEqual([]);
  });

  it('o Administrador pode ser criado para a igreja toda', async () => {
    const { bed, create } = await setup();

    const result = await create(
      'novo-admin@igreja.com',
      bed.admin.roleId,
      null,
    );

    expect(result.user.roles[0]?.roleName).toBe('Administrador');
  });

  it('audita a criação com ids apenas: sem e-mail e sem senha', async () => {
    const { bed, secretary, create } = await setup();

    const { user, temporaryPassword } = await create();

    expect(bed.audit.entries).toEqual([
      {
        organizationId: ORGANIZATION,
        actorId: bed.adminContext.actorId,
        action: 'user.created',
        entity: 'user',
        entityId: user.id,
        metadata: {
          roleId: secretary.id,
          congregationId: CONGREGATION,
          memberId: null,
        },
      },
    ]);
    const trail = JSON.stringify(bed.audit.entries);
    expect(trail).not.toContain('maria@');
    expect(trail).not.toContain(temporaryPassword);
  });
});
