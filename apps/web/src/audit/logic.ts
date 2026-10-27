import type { ListAuditQuery } from '@igreja/contracts';
import type { FieldErrors } from '../congregations/form';

/*
 * Regras de TELA da trilha de auditoria (ADR 0017). A trilha só tem ids, ações e contexto técnico (nunca dado pessoal); aqui
 * os códigos viram texto em português e o filtro de dias vira o intervalo de instantes que a API espera.
 */

/** O filtro "módulo" casa com o começo da ação (`member` casa com `member.viewed`, `member.updated`...). */
export const AUDIT_MODULES = [
  { value: 'finance', label: 'Financeiro' },
  { value: 'member', label: 'Membros' },
  { value: 'user', label: 'Usuários' },
  { value: 'role', label: 'Papéis' },
  { value: 'audit', label: 'Consultas à trilha' },
] as const;

const ACTION_LABELS: Readonly<Record<string, string>> = {
  'audit.queried': 'Consultou a trilha',
  'finance.account_created': 'Criou uma conta',
  'finance.account_updated': 'Alterou uma conta',
  'finance.category_created': 'Criou uma categoria',
  'finance.category_updated': 'Alterou uma categoria',
  'finance.contributors_searched': 'Buscou um contribuinte',
  'finance.default_categories_ensured': 'Criou as categorias padrão',
  'finance.entry_approved': 'Aprovou um pedido',
  'finance.entry_cancelled': 'Cancelou um pedido',
  'finance.entry_rejected': 'Recusou um pedido',
  'finance.expense_requested': 'Pediu uma saída',
  'finance.income_recorded': 'Registrou uma entrada',
  'finance.member_contributions_viewed': 'Viu o extrato de um membro',
  'finance.opening_balance_requested': 'Pediu um saldo inicial',
  'finance.reversal_requested': 'Pediu um estorno',
  'finance.transfer_requested': 'Pediu um repasse',
  'member.anonymized': 'Anonimizou um membro',
  'member.event_recorded': 'Registrou um fato na história',
  'member.listed': 'Listou membros',
  'member.registered': 'Cadastrou um membro',
  'member.stats_read': 'Viu a contagem de membros',
  'member.status_changed': 'Mudou a situação de um membro',
  'member.transferred': 'Transferiu um membro',
  'member.updated': 'Alterou um membro',
  'member.viewed': 'Abriu a ficha de um membro',
  'role.created': 'Criou um papel',
  'role.deleted': 'Excluiu um papel',
  'role.updated': 'Alterou um papel',
  'user.created': 'Criou um usuário',
  'user.disabled': 'Desativou um usuário',
  'user.enabled': 'Reativou um usuário',
  'user.password_reset': 'Redefiniu a senha de um usuário',
  'user.role_assigned': 'Atribuiu um papel',
  'user.role_revoked': 'Removeu um papel',
};

/** O texto da ação; um código novo, ainda sem texto, aparece como está (melhor que esconder). */
export const actionLabel = (action: string): string =>
  ACTION_LABELS[action] ?? action;

export interface AuditFilters {
  module: string;
  /** Dias "AAAA-MM-DD", como o campo de data entrega; vazio = sem limite. */
  from: string;
  to: string;
  actorId: string;
}

export const emptyAuditFilters = (): AuditFilters => ({
  module: '',
  from: '',
  to: '',
  actorId: '',
});

/** Começo e fim de um dia NO FUSO DE QUEM USA, em instante UTC (a API conta pelo instante, não pelo dia). */
export const dayStart = (day: string): string =>
  new Date(`${day}T00:00:00`).toISOString();
export const dayEnd = (day: string): string =>
  new Date(`${day}T23:59:59.999`).toISOString();

export function validateAuditFilters(filters: AuditFilters): FieldErrors {
  return filters.from !== '' && filters.to !== '' && filters.from > filters.to
    ? { to: 'O fim não pode ser antes do começo.' }
    : {};
}

/** O pedido para a API, só com o que foi informado. */
export function toAuditQuery(filters: AuditFilters): ListAuditQuery {
  return {
    ...(filters.module ? { module: filters.module } : {}),
    ...(filters.actorId ? { actorId: filters.actorId } : {}),
    ...(filters.from ? { from: dayStart(filters.from) } : {}),
    ...(filters.to ? { to: dayEnd(filters.to) } : {}),
  };
}

/** "26/10/2026 14:03", no fuso de quem usa (ou no informado, para o teste não depender da máquina). */
export function formatInstant(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso));
}
