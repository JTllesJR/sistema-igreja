import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DOMAIN_ERROR_STATUS,
  statusForDomainError,
} from './domain-error-status.js';

const SRC = join(import.meta.dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

/** Todo `code` passado ao construtor de um DomainError: super('modulo.codigo', ...). */
function declaredDomainErrorCodes(): string[] {
  const pattern = /super\(\s*'([a-z_]+\.[a-z_]+)'/g;
  const codes = new Set<string>();
  for (const file of sourceFiles(SRC)) {
    for (const match of readFileSync(file, 'utf8').matchAll(pattern)) {
      codes.add(match[1] ?? '');
    }
  }
  return [...codes].sort();
}

describe('statusForDomainError (código de domínio -> status HTTP)', () => {
  // Contrato com os clientes: mudar um status aqui quebra quem reage a ele. Por isso a tabela inteira é conferida,
  // e não só uma amostra: alterar um valor tem de ser uma decisão deliberada (e atualizar este teste).
  it('a tabela inteira (ADR 0011, seção 6)', () => {
    expect(DOMAIN_ERROR_STATUS).toEqual({
      'validation.invalid_value': 422,
      'concurrency.conflict': 409,
      'organization.not_found': 404,
      'organization.already_exists': 409,
      'organization.state_corrupted': 500,
      'organization.congregation_not_found': 404,
      'organization.congregation_name_taken': 409,
      'organization.congregation_inactive': 409,
      'organization.congregation_already_in_status': 409,
      'organization.congregation_already_headquarters': 409,
      'organization.cannot_deactivate_headquarters': 409,
      'members.not_found': 404,
      'members.access_denied': 403,
      'members.anonymized': 409,
      'members.already_in_status': 409,
      'members.already_in_congregation': 409,
      'members.congregation_unavailable': 422,
      'members.import_has_errors': 422,
      'finance.account_not_found': 404,
      'finance.category_not_found': 404,
      'finance.entry_not_found': 404,
      'finance.member_not_found': 404,
      'finance.account_name_taken': 409,
      'finance.category_name_taken': 409,
      'finance.entry_not_pending': 409,
      'finance.already_reversed': 409,
      'finance.access_denied': 403,
      'finance.approval_not_allowed': 403,
      'finance.self_approval_forbidden': 403,
      'finance.account_unavailable': 422,
      'finance.category_unavailable': 422,
      'finance.member_unavailable': 422,
      'finance.congregation_unavailable': 422,
      'finance.insufficient_balance': 422,
      'finance.not_reversible': 422,
      'finance.transfer_same_congregation': 422,
      'finance.transfer_requires_headquarters': 422,
      'calendar.event_not_found': 404,
      'calendar.access_denied': 403,
      'calendar.congregation_unavailable': 422,
      'calendar.not_an_occurrence': 422,
      'sunday_school.class_not_found': 404,
      'sunday_school.student_not_found': 404,
      'sunday_school.term_not_found': 404,
      'sunday_school.access_denied': 403,
      'sunday_school.class_name_in_use': 409,
      'sunday_school.student_already_exists': 409,
      'sunday_school.congregation_unavailable': 422,
      'sunday_school.member_unavailable': 422,
      'sunday_school.term_overlap': 422,
      'sunday_school.lesson_not_found': 404,
      'sunday_school.lesson_closed': 422,
      'sunday_school.cash_entry_not_found': 404,
      'sunday_school.magazine_movement_not_found': 404,
      'sunday_school.insufficient_cash': 422,
      'sunday_school.not_reversible': 422,
      'sunday_school.insufficient_magazines': 422,
      'canteen.product_not_found': 404,
      'canteen.supply_not_found': 404,
      'canteen.movement_not_found': 404,
      'canteen.access_denied': 403,
      'canteen.name_in_use': 409,
      'canteen.congregation_unavailable': 422,
      'canteen.insufficient_stock': 422,
      'canteen.register_not_found': 404,
      'canteen.register_already_open': 409,
      'canteen.sale_not_found': 404,
      'canteen.payment_not_found': 404,
      'canteen.already_cancelled': 422,
      'canteen.product_unavailable': 422,
      'canteen.member_unavailable': 422,
      'canteen.credit_refused': 422,
      'canteen.payment_exceeds_debt': 422,
      'canteen.credit_already_paid': 422,
      'canteen.register_closed': 422,
      'canteen.cash_entry_not_found': 404,
      'canteen.cash_entry_not_reversible': 422,
      'canteen.category_in_use': 409,
      'canteen.category_not_found': 404,
      'canteen.customer_not_found': 404,
      'canteen.order_already_received': 409,
      'canteen.order_cancelled': 409,
      'canteen.order_not_found': 404,
      'audit.access_denied': 403,
      'identity.invalid_credentials': 401,
      'identity.session_invalid': 401,
      'identity.session_reuse_detected': 401,
      'identity.permission_denied': 403,
      'identity.current_password_incorrect': 422,
      'identity.email_already_registered': 409,
      'identity.user_not_found': 404,
      'identity.photo_not_found': 404,
      'identity.unknown_organization': 404,
      'identity.role_name_taken': 409,
      'identity.system_role_immutable': 409,
      'identity.role_in_use': 409,
      'identity.member_already_linked': 409,
      'identity.member_not_found': 422,
      'identity.role_already_assigned': 409,
      'identity.last_administrator': 409,
      'identity.password_change_required': 403,
      'identity.assignment_not_found': 404,
      'identity.role_not_found': 404,
      'identity.administrator_scope_invalid': 422,
      'identity.congregation_unavailable': 422,
    });
  });

  it('statusForDomainError devolve o valor da tabela', () => {
    for (const [code, status] of Object.entries(DOMAIN_ERROR_STATUS)) {
      expect(statusForDomainError(code)).toBe(status);
    }
  });

  it('código desconhecido vira 500: a falha aparece, em vez de um palpite de 4xx', () => {
    expect(statusForDomainError('modulo.que_nao_existe')).toBe(500);
  });

  it('todo código declarado no código-fonte tem uma entrada na tabela', () => {
    const codes = declaredDomainErrorCodes();

    // Sanidade do próprio teste: se a varredura não achar nada, ele passaria sem proteger.
    expect(codes.length).toBeGreaterThanOrEqual(20);
    expect(codes.filter((code) => !(code in DOMAIN_ERROR_STATUS))).toEqual([]);
  });

  it('a tabela não guarda códigos que não existem mais', () => {
    const codes = new Set(declaredDomainErrorCodes());

    expect(
      Object.keys(DOMAIN_ERROR_STATUS).filter((c) => !codes.has(c)),
    ).toEqual([]);
  });
});
