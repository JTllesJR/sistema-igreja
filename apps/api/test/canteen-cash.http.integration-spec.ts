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

describe('Cantina, movimentos, fechamento e relatórios: API + PostgreSQL', () => {
  it('sangria, reforço estornado e despesas; fecha com a diferença; o Tesoureiro vê o histórico sem nomes', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;
    const cantina = await person(
      mine.auth,
      'cantina@central.com',
      'Cantina',
      sede,
    );
    const tesoureiro = await person(
      mine.auth,
      'tesoureiro@central.com',
      'Tesoureiro',
      sede,
    );
    const today = new Date().toISOString().slice(0, 10);

    const pastel = (
      await request(server)
        .post('/canteen/products')
        .set(cantina)
        .send({ congregationId: sede, name: 'Pastel', priceCents: 700 })
        .expect(201)
    ).body.id as string;
    const ana = (
      await request(server)
        .post('/members')
        .set(mine.auth)
        .send({ congregationId: sede, fullName: 'Ana Souza' })
        .expect(201)
    ).body.id as string;
    const sessionId = (
      await request(server)
        .post('/canteen/register')
        .set(cantina)
        .send({ congregationId: sede, date: today, openingCents: 5000 })
        .expect(201)
    ).body.id as string;
    const sell = (method: string, memberId: string | null) =>
      request(server)
        .post('/canteen/sales')
        .set(cantina)
        .send({
          sessionId,
          items: [{ productId: pastel, quantity: 2 }],
          method,
          memberId,
        });
    await sell('CASH', null).expect(201);
    await sell('CREDIT', ana).expect(201);

    const entry = (kind: string, amountCents: number, method = 'CASH') =>
      request(server).post('/canteen/cash-entries').set(cantina).send({
        sessionId,
        kind,
        method,
        amountCents,
        description: 'movimento de teste',
      });
    const supply = await entry('SUPPLY', 2000).expect(201);
    await entry('WITHDRAWAL', 3000).expect(201);
    await entry('WITHDRAWAL', 100, 'PIX').expect(422);
    await entry('EXPENSE', 800).expect(201);
    await entry('EXPENSE', 999, 'PIX').expect(201);
    await request(server)
      .post(`/canteen/cash-entries/${supply.body.id as string}/reverse`)
      .set(cantina)
      .send({ reason: 'não veio troco' })
      .expect(201);
    await request(server)
      .post(`/canteen/cash-entries/${supply.body.id as string}/reverse`)
      .set(cantina)
      .send({ reason: 'de novo' })
      .expect(422);

    // Esperado: 50,00 + 14,00 (venda em dinheiro) − 30,00 (sangria) − 8,00 (despesa) = 26,00. Contou 25,00.
    const closing = await request(server)
      .post(`/canteen/register/${sessionId}/close`)
      .set(cantina)
      .send({ countedCents: 2500, note: 'faltou uma moeda' })
      .expect(201);
    expect(closing.body).toMatchObject({
      expectedCents: 2600,
      countedCents: 2500,
      differenceCents: -100,
      note: 'faltou uma moeda',
    });
    const closed = await sell('CASH', null).expect(422);
    expect(closed.body.detail).toContain('já foi fechado');
    await request(server)
      .post(`/canteen/register/${sessionId}/close`)
      .set(cantina)
      .send({ countedCents: 2600, note: '' })
      .expect(422);

    // O Tesoureiro: o histórico do caixa, sem ler a Cantina nem quem deve.
    const period = { congregationId: sede, from: today, to: today };
    const history = await request(server)
      .get('/canteen/registers')
      .query(period)
      .set(tesoureiro)
      .expect(200);
    expect(history.body).toHaveLength(1);
    expect(history.body[0]).toMatchObject({
      date: today,
      closing: { differenceCents: -100 },
      totals: {
        salesCents: { CASH: 1400, CREDIT: 1400 },
        entriesCents: { SUPPLY: 0, WITHDRAWAL: 3000, EXPENSE: 1799 },
        cashInDrawerCents: 2600,
      },
    });
    expect(JSON.stringify(history.body)).not.toContain('Ana');
    await request(server)
      .get('/canteen/credit')
      .query({ congregationId: sede })
      .set(tesoureiro)
      .expect(403);
    await request(server)
      .get('/canteen/register')
      .query({ congregationId: sede, date: today })
      .set(tesoureiro)
      .expect(403);

    // O relatório: por produto, com o nome.
    const report = await request(server)
      .get('/canteen/reports/sales')
      .query(period)
      .set(cantina)
      .expect(200);
    expect(report.body.byProduct).toEqual([
      expect.objectContaining({
        productId: pastel,
        name: 'Pastel',
        quantity: 4,
        totalCents: 2800,
      }),
    ]);
    await request(server)
      .get('/canteen/reports/sales')
      .query({ congregationId: sede, from: '2026-01-01', to: '2026-12-31' })
      .set(cantina)
      .expect(422);
    await request(server)
      .get('/canteen/reports/sales')
      .query(period)
      .set(tesoureiro)
      .expect(403);
  });
});
