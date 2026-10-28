import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CreateAdministratorUseCase } from '../src/modules/identity-access/application/create-administrator.use-case.js';
import { CreateOrganizationUseCase } from '../src/modules/organization/application/create-organization.use-case.js';
import { ENV } from '../src/platform/config/config.module.js';
import type { Env } from '../src/platform/config/env.js';
import { PrismaService } from '../src/platform/database/prisma.service.js';
import { configureHttpApp } from '../src/platform/http/configure-http-app.js';
import { cleanDatabase } from './support/clean-database.js';

const PASSWORD = 'senha-super-segura-1';

let app: NestExpressApplication;
let prisma: PrismaService;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>();
  configureHttpApp(app, app.get<Env>(ENV));
  await app.init();
  prisma = app.get(PrismaService);
});

beforeEach(async () => {
  await cleanDatabase(prisma);
});

afterAll(async () => {
  await cleanDatabase(prisma);
  await app.close();
});

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Uma igreja de verdade (com sede) e o administrador dela, criados pelos mesmos casos de uso do operador. */
async function church(name: string, email: string) {
  const created = await app
    .get(CreateOrganizationUseCase)
    .execute({ name, headquarters: { name: `Sede ${name}` } });
  await app.get(CreateAdministratorUseCase).execute({
    organizationId: created.organizationId,
    email,
    password: PASSWORD,
  });
  const login = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  return { ...created, auth: bearer(login.body.accessToken as string) };
}

describe('usuário ligado ao membro (ADR 0026): API + PostgreSQL', () => {
  it('cria já ligado, aparece na lista e no /auth/me, desliga e liga de novo; um membro não ganha duas contas', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();
    const roles = await request(server)
      .get('/roles')
      .set(mine.auth)
      .expect(200);
    const secretary = (roles.body as { id: string; name: string }[]).find(
      (r) => r.name === 'Secretário',
    )!.id;
    const member = await request(server)
      .post('/members')
      .set(mine.auth)
      .send({ congregationId: mine.headquartersId, fullName: 'Maria Souza' })
      .expect(201);
    const memberId = member.body.id as string;

    const created = await request(server)
      .post('/users')
      .set(mine.auth)
      .send({
        email: 'maria@central.com',
        name: 'Maria Souza',
        roleId: secretary,
        congregationId: null,
        memberId,
      })
      .expect(201);
    const userId = created.body.user.id as string;
    expect(created.body.user.memberId).toBe(memberId);

    // A senha temporária leva à troca; depois do login, o /auth/me traz a ficha.
    const temporary = created.body.temporaryPassword as string;
    const first = await request(server)
      .post('/auth/login')
      .send({ email: 'maria@central.com', password: temporary })
      .expect(200);
    expect(first.body.user.memberId).toBe(memberId);

    await request(server)
      .post('/users')
      .set(mine.auth)
      .send({
        email: 'outra@central.com',
        name: 'Outra Pessoa',
        roleId: secretary,
        congregationId: null,
        memberId,
      })
      .expect(409);

    const unlinked = await request(server)
      .put(`/users/${userId}/member`)
      .set(mine.auth)
      .send({ memberId: null })
      .expect(200);
    expect(unlinked.body.memberId).toBeNull();
    await request(server)
      .put(`/users/${userId}/member`)
      .set(mine.auth)
      .send({ memberId })
      .expect(200);

    const list = await request(server).get('/users').set(mine.auth).expect(200);
    expect(
      (list.body as { id: string; memberId: string | null }[]).find(
        (u) => u.id === userId,
      )?.memberId,
    ).toBe(memberId);
  });

  it('membro de outra igreja é 422; usuário de outra igreja é 404', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const other = await church('Outra Igreja', 'admin@outra.com');
    const server = app.getHttpServer();
    const foreign = await request(server)
      .post('/members')
      .set(other.auth)
      .send({ congregationId: other.headquartersId, fullName: 'De Fora' })
      .expect(201);
    const me = await request(server).get('/auth/me').set(mine.auth).expect(200);

    const refused = await request(server)
      .put(`/users/${me.body.id as string}/member`)
      .set(mine.auth)
      .send({ memberId: foreign.body.id })
      .expect(422);
    expect(refused.body.detail).toContain('Membro não encontrado');

    await request(server)
      .put(`/users/${me.body.id as string}/member`)
      .set(other.auth)
      .send({ memberId: null })
      .expect(404);
  });
});
