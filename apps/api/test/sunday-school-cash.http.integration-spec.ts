/* Arquivo próprio: cada arquivo sobe a sua aplicação, e o limite de login (10 por minuto, ADR 0011) é por instância. */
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

/** Uma pessoa com um papel padrão, criada pelo Administrador e já com a senha trocada. */
async function person(
  admin: { Authorization: string },
  email: string,
  roleName: string,
  congregationId: string | null,
) {
  const server = app.getHttpServer();
  const roles = await request(server).get('/roles').set(admin).expect(200);
  const roleId = (roles.body as { id: string; name: string }[]).find(
    (r) => r.name === roleName,
  )!.id;
  const created = await request(server)
    .post('/users')
    .set(admin)
    .send({ email, name: 'Pessoa de Teste', roleId, congregationId })
    .expect(201);
  const temporary = created.body.temporaryPassword as string;
  const first = await request(server)
    .post('/auth/login')
    .send({ email, password: temporary })
    .expect(200);
  await request(server)
    .post('/auth/change-password')
    .set(bearer(first.body.accessToken as string))
    .send({ currentPassword: temporary, newPassword: PASSWORD })
    .expect(204);
  const login = await request(server)
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  return bearer(login.body.accessToken as string);
}

describe('EBD, o caixa e as revistas: API + PostgreSQL', () => {
  it('as ofertas do domingo fechado entram no caixa; despesa e estorno; o Tesoureiro vê só o caixa; revistas com estoque', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;

    const adultos = await request(server)
      .post('/sunday-school/classes')
      .set(mine.auth)
      .send({ congregationId: sede, name: 'Adultos' })
      .expect(201);
    await request(server)
      .put(
        `/sunday-school/lessons/2026-10-04/classes/${adultos.body.id as string}`,
      )
      .set(mine.auth)
      .send({ presentStudentIds: [], visitors: 3, offeringCents: 1500 })
      .expect(204);
    const balance = async (auth: { Authorization: string }) =>
      (
        await request(server)
          .get('/sunday-school/cash')
          .query({ congregationId: sede })
          .set(auth)
          .expect(200)
      ).body.balanceCents as number;
    // Domingo aberto: a oferta ainda não conta.
    expect(await balance(mine.auth)).toBe(0);
    await request(server)
      .post('/sunday-school/lessons/2026-10-04/close')
      .set(mine.auth)
      .send({ congregationId: sede })
      .expect(204);
    expect(await balance(mine.auth)).toBe(1500);

    const spend = (amountCents: number) =>
      request(server).post('/sunday-school/cash/entries').set(mine.auth).send({
        congregationId: sede,
        direction: 'OUT',
        amountCents,
        date: '2026-10-05',
        description: 'Giz e papel',
      });
    const refused = await spend(2000).expect(422);
    expect(refused.body.detail).toContain('não tem saldo');
    const expense = await spend(500).expect(201);
    await request(server)
      .post(`/sunday-school/cash/entries/${expense.body.id as string}/reverse`)
      .set(mine.auth)
      .send({ date: '2026-10-06', reason: 'era da Tesouraria' })
      .expect(201);
    await request(server)
      .post(`/sunday-school/cash/entries/${expense.body.id as string}/reverse`)
      .set(mine.auth)
      .send({ date: '2026-10-06', reason: 'de novo' })
      .expect(422);
    expect(await balance(mine.auth)).toBe(1500);

    const treasurer = await person(
      mine.auth,
      'tesoureiro@central.com',
      'Tesoureiro',
      sede,
    );
    expect(await balance(treasurer)).toBe(1500);
    await request(server)
      .get('/sunday-school/classes')
      .set(treasurer)
      .expect(403);
    await spend(1).set(treasurer).expect(403);

    const magazine = (kind: string, quantity: number) =>
      request(server)
        .post('/sunday-school/magazines')
        .set(mine.auth)
        .send({
          congregationId: sede,
          quarter: '2026-T4',
          title: 'Lições Bíblicas Adultos',
          kind,
          classId: kind === 'DISTRIBUTED' ? adultos.body.id : null,
          quantity,
          date: '2026-10-01',
        });
    await magazine('RECEIVED', 20).expect(201);
    await magazine('DISTRIBUTED', 25).expect(422);
    await magazine('DISTRIBUTED', 18).expect(201);
    const stock = await request(server)
      .get('/sunday-school/magazines')
      .query({ congregationId: sede, quarter: '2026-T4' })
      .set(mine.auth)
      .expect(200);
    expect(stock.body.stock).toEqual([
      {
        title: 'Lições Bíblicas Adultos',
        received: 20,
        distributed: 18,
        balance: 2,
      },
    ]);
  });
});
