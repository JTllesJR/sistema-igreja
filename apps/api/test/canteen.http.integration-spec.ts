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

describe('Cantina, categorias e fotos dos produtos (ADR 0033): API + PostgreSQL', () => {
  // PNG de 1 pixel (o mesmo do e2e da foto de perfil).
  const PIXEL = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
    'base64',
  );

  it('categoria com produtos não se apaga; a foto entra, sai e não vaza para outra igreja', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const other = await church('Igreja Vizinha', 'admin@vizinha.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;

    const drinks = await request(server)
      .post('/canteen/categories')
      .set(mine.auth)
      .send({ congregationId: sede, name: 'Bebidas' })
      .expect(201);
    await request(server)
      .post('/canteen/categories')
      .set(mine.auth)
      .send({ congregationId: sede, name: 'bebidas' })
      .expect(409);
    const juice = await request(server)
      .post('/canteen/products')
      .set(mine.auth)
      .send({ congregationId: sede, name: 'Suco', priceCents: 600 })
      .expect(201);
    const id = juice.body.id as string;
    await request(server)
      .put(`/canteen/products/${id}`)
      .set(mine.auth)
      .send({
        name: 'Suco',
        priceCents: 600,
        active: true,
        categoryId: drinks.body.id,
      })
      .expect(200);
    const categories = await request(server)
      .get('/canteen/categories')
      .query({ congregationId: sede })
      .set(mine.auth)
      .expect(200);
    expect(categories.body).toEqual([
      expect.objectContaining({ name: 'Bebidas', productCount: 1 }),
    ]);
    const refused = await request(server)
      .delete(`/canteen/categories/${drinks.body.id as string}`)
      .set(mine.auth)
      .expect(409);
    expect(refused.body.detail).toContain('1 produto usa esta categoria');

    // Foto: PNG de verdade entra; texto com cara de foto, não.
    const withPhoto = await request(server)
      .put(`/canteen/products/${id}/photo`)
      .set(mine.auth)
      .attach('photo', PIXEL, {
        filename: 'suco.png',
        contentType: 'image/png',
      })
      .expect(200);
    expect(withPhoto.body).toMatchObject({ categoryId: drinks.body.id });
    expect(withPhoto.body.photoId).toEqual(expect.any(String));
    await request(server)
      .put(`/canteen/products/${id}/photo`)
      .set(mine.auth)
      .attach('photo', Buffer.from('não sou foto'), {
        filename: 'falsa.jpg',
        contentType: 'image/jpeg',
      })
      .expect(422);
    const photo = await request(server)
      .get(`/canteen/products/${id}/photo`)
      .set(mine.auth)
      .expect(200);
    expect(photo.headers['content-type']).toContain('image/png');
    // Outra igreja: a foto "não existe".
    await request(server)
      .get(`/canteen/products/${id}/photo`)
      .set(other.auth)
      .expect(404);

    await request(server)
      .delete(`/canteen/products/${id}/photo`)
      .set(mine.auth)
      .expect(200);
    await request(server)
      .get(`/canteen/products/${id}/photo`)
      .set(mine.auth)
      .expect(404);
  });
});

describe('Cantina, clientes (ADR 0033): API + PostgreSQL', () => {
  it('cadastra com telefone (só dígitos), acha na busca única, edita, apaga; outra igreja não vê', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const other = await church('Igreja Vizinha', 'admin@vizinha.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;

    const lia = await request(server)
      .post('/canteen/customers')
      .set(mine.auth)
      .send({
        congregationId: sede,
        name: 'Lia Visitante',
        phone: '(27) 99999-1234',
      })
      .expect(201);
    expect(lia.body).toMatchObject({
      name: 'Lia Visitante',
      phone: '27999991234',
    });
    await request(server)
      .post('/canteen/customers')
      .set(mine.auth)
      .send({ congregationId: sede, name: 'Rui', phone: '1234' })
      .expect(422);

    const buyers = await request(server)
      .get('/canteen/buyers')
      .query({ congregationId: sede, search: 'lia' })
      .set(mine.auth)
      .expect(200);
    expect(buyers.body).toEqual([
      expect.objectContaining({ kind: 'customer', name: 'Lia Visitante' }),
    ]);
    // Outra igreja: a consulta é sempre filtrada pela igreja de quem pede (ADR 0003), então volta vazia.
    const leaked = await request(server)
      .get('/canteen/customers')
      .query({ congregationId: sede })
      .set(other.auth)
      .expect(200);
    expect(leaked.body).toEqual([]);

    await request(server)
      .put(`/canteen/customers/${lia.body.id as string}`)
      .set(mine.auth)
      .send({ name: 'Lia Souza', phone: null })
      .expect(200);
    await request(server)
      .delete(`/canteen/customers/${lia.body.id as string}`)
      .set(mine.auth)
      .expect(204);
    const list = await request(server)
      .get('/canteen/customers')
      .query({ congregationId: sede })
      .set(mine.auth)
      .expect(200);
    expect(list.body).toEqual([]);
  });
});

describe('Cantina, pedidos (ADR 0033): API + PostgreSQL', () => {
  it('pedido para um nome digitado: edita, recebe, cancelar a venda reabre; fiado para nome é 422', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;
    const register = await request(server)
      .post('/canteen/register')
      .set(mine.auth)
      .send({ congregationId: sede, date: '2026-11-26', openingCents: 5000 })
      .expect(201);
    const sessionId = register.body.id as string;
    const product = async (name: string, priceCents: number) =>
      (
        await request(server)
          .post('/canteen/products')
          .set(mine.auth)
          .send({ congregationId: sede, name, priceCents })
          .expect(201)
      ).body.id as string;
    const pastel = await product('Pastel', 700);
    const suco = await product('Suco', 500);

    const order = await request(server)
      .post('/canteen/orders')
      .set(mine.auth)
      .send({
        sessionId,
        buyer: { kind: 'name', name: 'Lia Visitante' },
        items: [{ productId: pastel, quantity: 1 }],
      })
      .expect(201);
    expect(order.body).toMatchObject({
      number: 1,
      status: 'OPEN',
      totalCents: 700,
    });
    const id = order.body.id as string;

    await request(server)
      .put(`/canteen/orders/${id}`)
      .set(mine.auth)
      .send({
        items: [
          { productId: pastel, quantity: 1 },
          { productId: suco, quantity: 2 },
        ],
      })
      .expect(200);
    await request(server)
      .post(`/canteen/orders/${id}/receive`)
      .set(mine.auth)
      .send({ sessionId, method: 'CREDIT' })
      .expect(422);
    const received = await request(server)
      .post(`/canteen/orders/${id}/receive`)
      .set(mine.auth)
      .send({ sessionId, method: 'CASH' })
      .expect(200);
    expect(received.body.totalCents).toBe(1700);
    const today = await request(server)
      .get('/canteen/orders')
      .query({ congregationId: sede, view: 'received', date: '2026-11-26' })
      .set(mine.auth)
      .expect(200);
    expect(today.body).toEqual([
      expect.objectContaining({ id, status: 'RECEIVED' }),
    ]);

    await request(server)
      .post(`/canteen/sales/${received.body.saleId as string}/cancel`)
      .set(mine.auth)
      .send({ reason: 'recebido na forma errada' })
      .expect(204);
    const open = await request(server)
      .get('/canteen/orders')
      .query({ congregationId: sede, view: 'open' })
      .set(mine.auth)
      .expect(200);
    expect(open.body).toEqual([
      expect.objectContaining({ id, status: 'OPEN' }),
    ]);
    const count = await request(server)
      .get('/canteen/orders/open-count')
      .query({ congregationId: sede })
      .set(mine.auth)
      .expect(200);
    expect(count.body).toMatchObject({ count: 1 });
    expect(count.body.totalCents).toBeGreaterThan(0);
  });
});
