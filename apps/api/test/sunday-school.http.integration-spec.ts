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

describe('EBD: API + PostgreSQL de ponta a ponta', () => {
  it('classe, aluno membro e não membro, mandato; a trilha não guarda nomes nem telefone', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;

    const adultos = await request(server)
      .post('/sunday-school/classes')
      .set(mine.auth)
      .send({ congregationId: sede, name: 'Adultos' })
      .expect(201);
    await request(server)
      .post('/sunday-school/classes')
      .set(mine.auth)
      .send({ congregationId: sede, name: 'ADULTOS' })
      .expect(409);

    const member = await request(server)
      .post('/members')
      .set(mine.auth)
      .send({ congregationId: sede, fullName: 'Ana Souza' })
      .expect(201);
    const found = await request(server)
      .get('/sunday-school/members')
      .query({ congregationId: sede, search: 'ana' })
      .set(mine.auth)
      .expect(200);
    expect(found.body).toEqual([{ id: member.body.id, fullName: 'Ana Souza' }]);

    const enroll = (body: object) =>
      request(server)
        .post('/sunday-school/students')
        .set(mine.auth)
        .send({
          congregationId: sede,
          classId: adultos.body.id,
          from: '2026-02-01',
          memberId: null,
          name: null,
          phone: null,
          ...body,
        });
    await enroll({ memberId: member.body.id }).expect(201);
    await enroll({ memberId: member.body.id }).expect(409);
    await enroll({ name: 'Visitante Teste', phone: '(81) 99999-8888' }).expect(
      201,
    );

    const students = await request(server)
      .get('/sunday-school/students')
      .query({ classId: adultos.body.id })
      .set(mine.auth)
      .expect(200);
    expect(
      (students.body as { name: string; phone: string | null }[]).map((s) => [
        s.name,
        s.phone,
      ]),
    ).toEqual([
      ['Ana Souza', null],
      ['Visitante Teste', '81999998888'],
    ]);

    const term = {
      congregationId: sede,
      role: 'SUPERINTENDENT_1',
      memberId: member.body.id,
      classId: null,
      from: '2026-01-01',
      until: null,
    };
    await request(server)
      .post('/sunday-school/terms')
      .set(mine.auth)
      .send(term)
      .expect(201);
    const overlap = await request(server)
      .post('/sunday-school/terms')
      .set(mine.auth)
      .send({ ...term, from: '2026-07-01' })
      .expect(422);
    expect(overlap.body.detail).toContain('Encerre o mandato anterior');

    const trail = await prisma.auditLog.findMany({
      where: { action: { startsWith: 'sunday_school.' } },
    });
    expect(trail.map((t) => t.action)).toEqual(
      expect.arrayContaining([
        'sunday_school.class_created',
        'sunday_school.members_searched',
        'sunday_school.student_registered',
        'sunday_school.students_listed',
        'sunday_school.term_started',
      ]),
    );
    expect(JSON.stringify(trail)).not.toMatch(/Ana|Visitante|8199/);
  });

  it('Secretário da EBD cuida da EBD sem ver o financeiro; Tesoureiro não vê a EBD; outra igreja recebe 404', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const other = await church('Outra Igreja', 'admin@outra.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;

    const ebd = await person(
      mine.auth,
      'ebd@central.com',
      'Secretário da EBD',
      sede,
    );
    const created = await request(server)
      .post('/sunday-school/classes')
      .set(ebd)
      .send({ congregationId: sede, name: 'Jovens' })
      .expect(201);
    await request(server).get('/finance/accounts').set(ebd).expect(403);
    await request(server).get('/members').set(ebd).expect(403);

    const treasurer = await person(
      mine.auth,
      'tesoureiro@central.com',
      'Tesoureiro',
      sede,
    );
    await request(server)
      .get('/sunday-school/classes')
      .set(treasurer)
      .expect(403);

    await request(server)
      .put(`/sunday-school/classes/${created.body.id as string}`)
      .set(other.auth)
      .send({ name: 'Roubada', active: true })
      .expect(404);
  });
});

describe('EBD, o domingo: API + PostgreSQL', () => {
  it('chamada, fechamento, edição recusada, reabertura com motivo e o Relatório Dominical', async () => {
    const mine = await church('Igreja Central', 'admin@central.com');
    const other = await church('Outra Igreja', 'admin@outra.com');
    const server = app.getHttpServer();
    const sede = mine.headquartersId;

    const adultos = await request(server)
      .post('/sunday-school/classes')
      .set(mine.auth)
      .send({ congregationId: sede, name: 'Adultos' })
      .expect(201);
    const ana = await request(server)
      .post('/members')
      .set(mine.auth)
      .send({ congregationId: sede, fullName: 'Ana Souza' })
      .expect(201);
    const student = await request(server)
      .post('/sunday-school/students')
      .set(mine.auth)
      .send({
        congregationId: sede,
        classId: adultos.body.id,
        from: '2026-02-01',
        memberId: ana.body.id,
        name: null,
        phone: null,
      })
      .expect(201);
    await request(server)
      .post('/sunday-school/terms')
      .set(mine.auth)
      .send({
        congregationId: sede,
        role: 'SUPERINTENDENT_1',
        memberId: ana.body.id,
        classId: null,
        from: '2026-01-01',
        until: null,
      })
      .expect(201);

    const lesson = await request(server)
      .get('/sunday-school/lessons/2026-10-04')
      .query({ congregationId: sede })
      .set(mine.auth)
      .expect(200);
    expect(lesson.body.classes[0].students).toEqual([
      { id: student.body.id, name: 'Ana Souza' },
    ]);

    const record = (body: object) =>
      request(server)
        .put(
          `/sunday-school/lessons/2026-10-04/classes/${adultos.body.id as string}`,
        )
        .set(mine.auth)
        .send({
          presentStudentIds: [student.body.id],
          visitors: 2,
          offeringCents: 1500,
          ...body,
        });
    await record({}).expect(204);
    await request(server)
      .post('/sunday-school/lessons/2026-10-04/close')
      .set(mine.auth)
      .send({ congregationId: sede })
      .expect(204);
    const refused = await record({ visitors: 5 }).expect(422);
    expect(refused.body.detail).toContain('já foi fechado');

    await request(server)
      .post('/sunday-school/lessons/2026-10-04/reopen')
      .set(mine.auth)
      .send({ congregationId: sede, reason: 'Faltaram visitantes' })
      .expect(204);
    await record({ visitors: 5 }).expect(204);

    const report = await request(server)
      .get('/sunday-school/lessons/2026-10-04/report')
      .query({ congregationId: sede })
      .set(mine.auth)
      .expect(200);
    expect(report.body.officers).toEqual([
      { role: 'SUPERINTENDENT_1', memberName: 'Ana Souza' },
    ]);
    expect(report.body.total).toEqual({
      enrolled: 1,
      present: 1,
      absent: 0,
      visitors: 5,
      total: 6,
      offeringCents: 1500,
    });

    await request(server)
      .get('/sunday-school/lessons/2026-10-04/report')
      .query({ congregationId: sede })
      .set(other.auth)
      .expect(404);

    const trail = await prisma.auditLog.findMany({
      where: { action: { startsWith: 'sunday_school.lesson' } },
    });
    expect(trail.map((t) => t.action).sort()).toEqual([
      'sunday_school.lesson_closed',
      'sunday_school.lesson_reopened',
      'sunday_school.lesson_viewed',
    ]);
    expect(JSON.stringify(trail)).not.toMatch(/Ana|Faltaram/);
  });
});
