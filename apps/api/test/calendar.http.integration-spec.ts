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

const sunday = (congregationId: string) => ({
  congregationId,
  title: 'Culto de domingo',
  description: null,
  location: 'Templo',
  responsible: 'Pr. João Silva',
  department: 'Louvor',
  category: 'WORSHIP',
  isPublic: true,
  status: 'CONFIRMED',
  start: '2026-10-04T19:00',
  end: '2026-10-04T21:00',
  recurrence: { frequency: 'WEEKLY', until: null },
});

describe('agenda: API + PostgreSQL de ponta a ponta', () => {
  it('cadastra um culto semanal, cancela uma ocorrência, lista o mês e acusa conflito; a trilha não guarda o responsável', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();

    const created = await request(server)
      .post('/calendar/events')
      .set(mine.auth)
      .send(sunday(mine.headquartersId));
    expect(created.status).toBe(201);
    const id = created.body.id as string;

    await request(server)
      .put(`/calendar/events/${id}/occurrences/2026-10-11`)
      .set(mine.auth)
      .send({
        start: '2026-10-11T19:00',
        end: '2026-10-11T21:00',
        location: 'Templo',
        status: 'CANCELLED',
      })
      .expect(200);

    const month = await request(server)
      .get('/calendar/occurrences')
      .query({ from: '2026-10-01', to: '2026-10-31' })
      .set(mine.auth)
      .expect(200);
    expect(
      (month.body as { date: string; status: string }[]).map((o) => [
        o.date,
        o.status,
      ]),
    ).toEqual([
      ['2026-10-04', 'CONFIRMED'],
      ['2026-10-11', 'CANCELLED'],
      ['2026-10-18', 'CONFIRMED'],
      ['2026-10-25', 'CONFIRMED'],
    ]);

    const conflicts = await request(server)
      .post('/calendar/conflicts')
      .set(mine.auth)
      .send({
        congregationId: mine.headquartersId,
        location: 'templo',
        start: '2026-10-18T20:00',
        end: '2026-10-18T22:00',
        recurrence: null,
        excludeEventId: null,
      })
      .expect(200);
    expect(conflicts.body).toHaveLength(1);

    const trail = await prisma.auditLog.findMany({
      where: { entity: 'calendar_event' },
      orderBy: { occurredAt: 'asc' },
    });
    expect(trail.map((t) => t.action)).toEqual([
      'calendar.event_created',
      'calendar.occurrence_changed',
    ]);
    expect(JSON.stringify(trail)).not.toContain('João');
  });

  it('quem só lê vê a agenda mas não cadastra (403); outra igreja não vê o evento (404)', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const other = await church('Outra Igreja', 'admin@outra.com');
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/calendar/events')
      .set(mine.auth)
      .send(sunday(mine.headquartersId))
      .expect(201);

    const treasurer = await person(
      mine.auth,
      'tesoureiro@central.com',
      'Tesoureiro',
      mine.headquartersId,
    );
    await request(server)
      .get('/calendar/occurrences')
      .query({ from: '2026-10-01', to: '2026-10-31' })
      .set(treasurer)
      .expect(200);
    await request(server)
      .post('/calendar/events')
      .set(treasurer)
      .send(sunday(mine.headquartersId))
      .expect(403);

    await request(server)
      .get(`/calendar/events/${created.body.id as string}`)
      .set(other.auth)
      .expect(404);
  });

  it('regra do domínio responde 422 com a mensagem (fim antes do início; data que não é ocorrência)', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();

    const invalid = await request(server)
      .post('/calendar/events')
      .set(mine.auth)
      .send({ ...sunday(mine.headquartersId), end: '2026-10-04T18:00' })
      .expect(422);
    expect(invalid.body.detail).toContain('O fim deve ser depois do início');

    const created = await request(server)
      .post('/calendar/events')
      .set(mine.auth)
      .send(sunday(mine.headquartersId))
      .expect(201);
    await request(server)
      .put(
        `/calendar/events/${created.body.id as string}/occurrences/2026-10-12`,
      )
      .set(mine.auth)
      .send({
        start: '2026-10-12T19:00',
        end: '2026-10-12T21:00',
        location: null,
        status: 'CANCELLED',
      })
      .expect(422);
  });
});
