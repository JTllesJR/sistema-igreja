import type { TermView } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import { isActive, officeBoard, validateStudent } from './logic';

const term = (
  role: TermView['role'],
  from: string,
  until: string | null,
  memberName = 'Ana',
): TermView => ({
  id: `${role}-${from}`,
  congregationId: 'c1',
  role,
  memberId: 'm1',
  memberName,
  classId: null,
  from,
  until,
  canEdit: true,
});

describe('mandatos', () => {
  it('vigente inclui o primeiro e o último dia', () => {
    const t = term('SECRETARY', '2026-01-01', '2026-06-30');
    expect(isActive(t, '2025-12-31')).toBe(false);
    expect(isActive(t, '2026-01-01')).toBe(true);
    expect(isActive(t, '2026-06-30')).toBe(true);
    expect(isActive(t, '2026-07-01')).toBe(false);
  });

  it('quadro de cargos: quem está hoje e o histórico do mais recente ao mais antigo, sem professores', () => {
    const board = officeBoard(
      [
        term('SUPERINTENDENT_1', '2024-01-01', '2024-12-31', 'Primeiro'),
        term('SUPERINTENDENT_1', '2025-01-01', '2025-12-31', 'Segundo'),
        term('SUPERINTENDENT_1', '2026-01-01', null, 'Atual'),
        term('TEACHER', '2026-01-01', null, 'Professor'),
      ],
      '2026-10-27',
    );
    expect(board.map((b) => b.role)).toEqual([
      'SUPERINTENDENT_1',
      'SUPERINTENDENT_2',
      'SUPERINTENDENT_3',
      'SECRETARY',
    ]);
    expect(board[0]?.current?.memberName).toBe('Atual');
    expect(board[0]?.past.map((t) => t.memberName)).toEqual([
      'Segundo',
      'Primeiro',
    ]);
    expect(board[3]?.current).toBeNull();
  });
});

describe('aluno novo', () => {
  const base = {
    kind: 'GUEST' as const,
    memberId: null,
    name: 'Visitante',
    phone: '',
    from: '2026-02-01',
  };

  it('membro exige a escolha; não membro exige nome e aceita telefone vazio', () => {
    expect(validateStudent(base)).toEqual({});
    expect(validateStudent({ ...base, kind: 'MEMBER' })).toEqual({
      memberId: 'Escolha o membro.',
    });
    expect(validateStudent({ ...base, name: ' ' })).toHaveProperty('name');
    expect(validateStudent({ ...base, phone: '123' })).toHaveProperty('phone');
    expect(validateStudent({ ...base, phone: '(81) 99999-8888' })).toEqual({});
    expect(validateStudent({ ...base, from: '' })).toHaveProperty('from');
  });
});
