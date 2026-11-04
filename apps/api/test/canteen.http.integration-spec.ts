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

describe('Cantina, cardápio e estoque: API + PostgreSQL', () => {
  it('a pessoa da Cantina cuida do cardápio e do estoque da SUA congregação e não vê mais nada', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;
    const filial = await request(server)
      .post('/congregations')
      .set(mine.auth)
      .send({ name: 'Filial' })
      .expect(201);
    const cantina = await person(
      mine.auth,
      'cantina@central.com',
      'Cantina',
      sede,
    );

    // Só a Cantina: nem membros, nem congregações, nem financeiro.
    await request(server).get('/members').set(cantina).expect(403);
    await request(server).get('/congregations').set(cantina).expect(403);
    await request(server).get('/finance/accounts').set(cantina).expect(403);
    // A lista de congregações vem da própria Cantina, e só com a dela.
    const congregations = await request(server)
      .get('/canteen/congregations')
      .set(cantina)
      .expect(200);
    expect((congregations.body as { id: string }[]).map((c) => c.id)).toEqual([
      sede,
    ]);

    const product = await request(server)
      .post('/canteen/products')
      .set(cantina)
      .send({ congregationId: sede, name: 'Pastel', priceCents: 700 })
      .expect(201);
    await request(server)
      .post('/canteen/products')
      .set(cantina)
      .send({ congregationId: sede, name: 'PASTEL', priceCents: 800 })
      .expect(409);
    await request(server)
      .post('/canteen/products')
      .set(cantina)
      .send({ congregationId: filial.body.id, name: 'Pastel', priceCents: 700 })
      .expect(403);
    await request(server)
      .put(`/canteen/products/${product.body.id as string}`)
      .set(cantina)
      .send({ name: 'Pastel de carne', priceCents: 750, active: true })
      .expect(200);

    const supply = await request(server)
      .post('/canteen/supplies')
      .set(cantina)
      .send({
        congregationId: sede,
        name: 'Óleo',
        unit: 'l',
        costCents: 900,
        minimumMilli: 2000,
      })
      .expect(201);
    const move = (
      reason: string,
      quantityMilli: number,
      note: string | null = null,
    ) =>
      request(server).post('/canteen/stock/movements').set(cantina).send({
        supplyId: supply.body.id,
        reason,
        quantityMilli,
        note,
        date: '2026-11-01',
      });
    await move('PURCHASE', 3000).expect(201);
    await move('CONSUMPTION', 5000).expect(422);
    await move('LOSS', 500).expect(422);
    const used = await move('CONSUMPTION', 1500).expect(201);
    const stock = async () =>
      (
        await request(server)
          .get('/canteen/stock')
          .query({ congregationId: sede })
          .set(cantina)
          .expect(200)
      ).body.supplies[0] as { balanceMilli: number; belowMinimum: boolean };
    expect(await stock()).toMatchObject({
      balanceMilli: 1500,
      belowMinimum: true,
    });
    await request(server)
      .delete(`/canteen/stock/movements/${used.body.id as string}`)
      .set(cantina)
      .expect(204);
    expect(await stock()).toMatchObject({
      balanceMilli: 3000,
      belowMinimum: false,
    });

    // Outra igreja não enxerga nada disto: o administrador dela passa no escopo (igreja toda), mas a consulta é filtrada
    // pela igreja dele (ADR 0003) e volta vazia.
    const other = await church('Igreja Vizinha', 'admin@vizinha.com');
    const foreign = await request(server)
      .get('/canteen/stock')
      .query({ congregationId: sede })
      .set(other.auth)
      .expect(200);
    expect(foreign.body).toEqual({ supplies: [], movements: [] });
  });
});
