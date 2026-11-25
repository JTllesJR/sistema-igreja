import { describe, expect, it, vi } from 'vitest';
import { createHttp } from './http';

function fakeFetch(response: Response) {
  const calls: RequestInit[] = [];
  const fn = vi.fn((_url: string | URL | Request, init?: RequestInit) => {
    calls.push(init ?? {});
    return Promise.resolve(response);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

describe('createHttp: arquivos (foto de perfil, ADR 0029)', () => {
  it('FormData vai como está: sem virar JSON e sem Content-Type (o navegador põe o boundary)', async () => {
    const fake = fakeFetch(new Response(null, { status: 204 }));
    const form = new FormData();
    form.append('photo', new Blob(['x'], { type: 'image/webp' }), 'foto.webp');

    await createHttp({ fetch: fake.fetch, baseUrl: 'http://api' }).request(
      '/auth/me/photo',
      { method: 'PUT', body: form, accessToken: 't' },
      null,
    );

    expect(fake.calls[0]?.body).toBe(form);
    expect(fake.calls[0]?.headers).toEqual({ Authorization: 'Bearer t' });
  });

  it('responseType blob devolve os bytes, sem passar por schema', async () => {
    const fake = fakeFetch(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      }),
    );

    const blob = await createHttp({
      fetch: fake.fetch,
      baseUrl: 'http://api',
    }).request<Blob>(
      '/users/u1/photo',
      { method: 'GET', responseType: 'blob' },
      null,
    );

    expect(blob.type).toBe('image/png');
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([1, 2, 3]);
  });
});
