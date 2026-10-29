import { describe, expect, it } from 'vitest';
import { listOrganizationsCommand } from './list-organizations.command.js';

function terminal() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: {
      out: (line: string) => void out.push(line),
      err: (line: string) => void err.push(line),
    },
  };
}

const none = { execute: () => Promise.resolve([]) };

describe('pnpm cli list-organizations', () => {
  it('uma igreja por linha: id, TAB, nome', async () => {
    const t = terminal();
    const code = await listOrganizationsCommand(
      [],
      {
        execute: () =>
          Promise.resolve([
            { id: 'a1', name: 'Igreja Central' },
            { id: 'b2', name: 'Igreja Norte' },
          ]),
      },
      t.io,
    );
    expect(code).toBe(0);
    expect(t.out).toEqual(['a1\tIgreja Central', 'b2\tIgreja Norte']);
  });

  it('sem igrejas avisa no stderr; opção desconhecida é uso incorreto (2)', async () => {
    const t = terminal();
    expect(await listOrganizationsCommand([], none, t.io)).toBe(0);
    expect(t.out).toEqual([]);
    expect(t.err).toEqual(['Nenhuma igreja cadastrada.']);
    expect(await listOrganizationsCommand(['--x'], none, t.io)).toBe(2);
  });
});
