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

describe('Cantina, caixa rápido e fiado: API + PostgreSQL', () => {
  it('abre o caixa, vende à vista e fiado, recusa acima do limite, recebe, cancela e lista quem deve', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;
    const cantina = await person(
      mine.auth,
      'cantina@central.com',
      'Cantina',
      sede,
    );
    // O dia do "celular": hoje em UTC (o servidor aceita hoje e ontem).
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

    // Sem caixa, a tela recebe "sem caixa".
    const register = async () =>
      (
        await request(server)
          .get('/canteen/register')
          .query({ congregationId: sede, date: today })
          .set(cantina)
          .expect(200)
      ).body as {
        session: { id: string } | null;
        sales: { id: string; memberName: string | null }[];
        totals: {
          salesCents: Record<string, number>;
          cashInDrawerCents: number;
        };
      };
    expect((await register()).session).toBeNull();

    const sessionId = (
      await request(server)
        .post('/canteen/register')
        .set(cantina)
        .send({ congregationId: sede, date: today, openingCents: 5000 })
        .expect(201)
    ).body.id as string;
    await request(server)
      .post('/canteen/register')
      .set(cantina)
      .send({ congregationId: sede, date: today, openingCents: 0 })
      .expect(409);

    const sell = (method: string, quantity: number, memberId: string | null) =>
      request(server)
        .post('/canteen/sales')
        .set(cantina)
        .send({
          sessionId,
          items: [{ productId: pastel, quantity }],
          method,
          memberId,
        });
    const cash = await sell('CASH', 2, null).expect(201);
    expect(cash.body.totalCents).toBe(1400);
    // Fiado sem membro: o formato passa, a regra recusa (422).
    await sell('CREDIT', 1, null).expect(422);

    await request(server)
      .put('/canteen/credit/limit')
      .set(cantina)
      .send({ congregationId: sede, limitCents: 1000 })
      .expect(204);
    await sell('CREDIT', 1, ana).expect(201);
    const refused = await sell('CREDIT', 1, ana).expect(422);
    expect(refused.body.detail).toContain('limite de R$ 10,00');

    const busca = await request(server)
      .get('/canteen/members')
      .query({ congregationId: sede, search: 'ana' })
      .set(cantina)
      .expect(200);
    expect(busca.body).toEqual([{ id: ana, fullName: 'Ana Souza' }]);

    const debtors = await request(server)
      .get('/canteen/credit')
      .query({ congregationId: sede })
      .set(cantina)
      .expect(200);
    expect(debtors.body).toEqual({
      limitCents: 1000,
      debtors: [
        {
          memberId: ana,
          fullName: 'Ana Souza',
          debtCents: 700,
          oldestOpenDate: today,
        },
      ],
    });

    await request(server)
      .post('/canteen/credit/payments')
      .set(cantina)
      .send({ sessionId, memberId: ana, amountCents: 800, method: 'PIX' })
      .expect(422);
    const paid = await request(server)
      .post('/canteen/credit/payments')
      .set(cantina)
      .send({ sessionId, memberId: ana, amountCents: 700, method: 'CASH' })
      .expect(201);
    const statement = await request(server)
      .get('/canteen/credit/member')
      .query({ congregationId: sede, memberId: ana })
      .set(cantina)
      .expect(200);
    expect(statement.body).toMatchObject({
      debtCents: 0,
      oldestOpenDate: null,
    });

    // Cancelar o recebimento devolve a dívida; cancelar a venda à vista tira do caixa.
    await request(server)
      .post(`/canteen/credit/payments/${paid.body.id as string}/cancel`)
      .set(cantina)
      .send({ reason: 'contou errado' })
      .expect(204);
    await request(server)
      .post(`/canteen/sales/${cash.body.id as string}/cancel`)
      .set(cantina)
      .send({ reason: 'lançada em dobro' })
      .expect(204);
    await request(server)
      .post(`/canteen/sales/${cash.body.id as string}/cancel`)
      .set(cantina)
      .send({ reason: 'de novo' })
      .expect(422);

    const after = await register();
    expect(after.totals.salesCents).toEqual({
      CASH: 0,
      PIX: 0,
      CARD: 0,
      CREDIT: 700,
    });
    expect(after.totals.cashInDrawerCents).toBe(5000);
    expect(after.sales.map((s) => s.memberName)).toEqual([null, 'Ana Souza']);

    // A trilha registra as leituras de nomes, mas nunca o nome.
    const trail = await prisma.auditLog.findMany({
      where: { action: { startsWith: 'canteen.' } },
    });
    expect(trail.map((t) => t.action)).toEqual(
      expect.arrayContaining([
        'canteen.register_opened',
        'canteen.sale_recorded',
        'canteen.debtors_read',
        'canteen.payment_cancelled',
      ]),
    );
    expect(JSON.stringify(trail)).not.toContain('Ana Souza');
  });

  it('quem não tem canteen:sell (o Tesoureiro) não vende; a Cantina não vê o caixa de outra congregação', async () => {
    const mine = await church('Igreja Norte', 'admin@norte.com');
    const server = app.getHttpServer();
    const today = new Date().toISOString().slice(0, 10);
    const filial = (
      await request(server)
        .post('/congregations')
        .set(mine.auth)
        .send({ name: 'Filial' })
        .expect(201)
    ).body.id as string;
    const sessionId = (
      await request(server)
        .post('/canteen/register')
        .set(mine.auth)
        .send({ congregationId: filial, date: today, openingCents: 0 })
        .expect(201)
    ).body.id as string;

    const tesoureiro = await person(
      mine.auth,
      'tesoureiro@norte.com',
      'Tesoureiro',
      filial,
    );
    await request(server)
      .post('/canteen/sales')
      .set(tesoureiro)
      .send({ sessionId, items: [], method: 'CASH', memberId: null })
      .expect(403);

    const cantinaSede = await person(
      mine.auth,
      'cantina@norte.com',
      'Cantina',
      mine.headquartersId,
    );
    await request(server)
      .get('/canteen/register')
      .query({ congregationId: filial, date: today })
      .set(cantinaSede)
      .expect(403);
    await request(server)
      .post('/canteen/credit/payments')
      .set(cantinaSede)
      .send({
        sessionId,
        memberId: mine.headquartersId,
        amountCents: 100,
        method: 'PIX',
      })
      .expect(404);

    // Agora ela também é da Diretoria (lê a Cantina da igreja toda): VÊ o caixa da filial, mas só VENDE na Sede.
    const roles = await request(server)
      .get('/roles')
      .set(mine.auth)
      .expect(200);
    const diretoria = (roles.body as { id: string; name: string }[]).find(
      (r) => r.name === 'Diretoria',
    )!.id;
    const user = await prisma.userAccount.findFirstOrThrow({
      where: { email: 'cantina@norte.com' },
    });
    await request(server)
      .post(`/users/${user.id}/assignments`)
      .set(mine.auth)
      .send({ roleId: diretoria, congregationId: null })
      .expect(200);
    await request(server)
      .get('/canteen/register')
      .query({ congregationId: filial, date: today })
      .set(cantinaSede)
      .expect(200);
    await request(server)
      .post('/canteen/credit/payments')
      .set(cantinaSede)
      .send({
        sessionId,
        memberId: mine.headquartersId,
        amountCents: 100,
        method: 'PIX',
      })
      .expect(403);
  });
});
