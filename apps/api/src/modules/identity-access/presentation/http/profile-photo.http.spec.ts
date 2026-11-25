import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { OrganizationId } from '../../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../../shared/testing/uuid-for.js';
import {
  type HttpTestApp,
  startHttpTestApp,
  TEST_ADMIN_EMAIL,
  TEST_PASSWORD,
} from './testing/http-test-app.js';

const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
]);
const PDF = Buffer.from('%PDF-1.7 não é foto');

let running: HttpTestApp | undefined;
afterEach(async () => {
  await running?.close();
  running = undefined;
});

async function tokenOf(app: HttpTestApp, email = TEST_ADMIN_EMAIL) {
  const response = await request(app.server)
    .post('/auth/login')
    .send({ email, password: TEST_PASSWORD });
  return { Authorization: `Bearer ${response.body.accessToken as string}` };
}

describe('Foto de perfil (ADR 0029)', () => {
  it('envia em PUT /auth/me/photo, a igreja vê em GET /users/:id/photo e DELETE tira', async () => {
    running = await startHttpTestApp();
    const admin = await tokenOf(running);
    const colleague = await running.addUser(1);
    const colleagueToken = await tokenOf(running, colleague.email);

    const sent = await request(running.server)
      .put('/auth/me/photo')
      .set(admin)
      .attach('photo', PNG, { filename: 'eu.png', contentType: 'image/png' });
    expect(sent.status).toBe(200);
    expect(sent.body.photoId).toEqual(expect.any(String));

    // Outra pessoa da MESMA igreja, sem permissão nenhuma, vê a foto (aparece no menu e na lista).
    const seen = await request(running.server)
      .get(`/users/${running.admin.userId}/photo`)
      .set(colleagueToken)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(seen.status).toBe(200);
    expect(seen.headers['content-type']).toBe('image/png');
    expect(seen.headers['cache-control']).toBe('private, no-cache');
    expect(Buffer.compare(seen.body as Buffer, PNG)).toBe(0);
    expect(running.audit.entries.at(-1)?.action).toBe('user.photo_changed');

    const removed = await request(running.server)
      .delete('/auth/me/photo')
      .set(admin);
    expect(removed.status).toBe(204);
    const gone = await request(running.server)
      .get(`/users/${running.admin.userId}/photo`)
      .set(admin);
    expect(gone.status).toBe(404);
    expect(gone.body.code).toBe('identity.photo_not_found');
  });

  it('arquivo que não é foto (mesmo dizendo image/jpeg) é recusado com 422', async () => {
    running = await startHttpTestApp();
    const admin = await tokenOf(running);

    const response = await request(running.server)
      .put('/auth/me/photo')
      .set(admin)
      .attach('photo', PDF, { filename: 'eu.jpg', contentType: 'image/jpeg' });

    expect(response.status).toBe(422);
    expect(response.body.detail).toContain('JPEG, PNG ou WebP');
  });

  it('arquivo acima de 2 MB é recusado com 413, antes de chegar ao domínio', async () => {
    running = await startHttpTestApp();
    const admin = await tokenOf(running);
    const big = Buffer.alloc(2 * 1024 * 1024 + 1);
    PNG.copy(big);

    const response = await request(running.server)
      .put('/auth/me/photo')
      .set(admin)
      .attach('photo', big, { filename: 'eu.png', contentType: 'image/png' });

    expect(response.status).toBe(413);
  });

  it('campo de texto junto com a foto é recusado (400): só o arquivo entra na memória', async () => {
    running = await startHttpTestApp();
    const admin = await tokenOf(running);

    const response = await request(running.server)
      .put('/auth/me/photo')
      .set(admin)
      .field('extra', 'x'.repeat(1000))
      .attach('photo', PNG, { filename: 'eu.png', contentType: 'image/png' });

    expect(response.status).toBe(400);
  });

  it('sem o arquivo: 422', async () => {
    running = await startHttpTestApp();
    const admin = await tokenOf(running);

    const response = await request(running.server)
      .put('/auth/me/photo')
      .set(admin);

    expect(response.status).toBe(422);
  });

  it('usuário de outra igreja não vê a foto (404) e sem login é 401', async () => {
    running = await startHttpTestApp();
    const admin = await tokenOf(running);
    await request(running.server)
      .put('/auth/me/photo')
      .set(admin)
      .attach('photo', PNG, { filename: 'eu.png', contentType: 'image/png' });
    const other = OrganizationId.of(uuidFor(2));
    running.directory.add(other);
    const outsider = await running.addUser(2, { organizationId: other });
    const outsiderToken = await tokenOf(running, outsider.email);

    const foreign = await request(running.server)
      .get(`/users/${running.admin.userId}/photo`)
      .set(outsiderToken);
    expect(foreign.status).toBe(404);

    const anonymous = await request(running.server).get(
      `/users/${running.admin.userId}/photo`,
    );
    expect(anonymous.status).toBe(401);
  });
});
