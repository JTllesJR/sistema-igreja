import type { Brand } from '../../../shared/domain/brand.js';
import { parseIdentifier } from '../../../shared/domain/identifiers.js';

export type ClassId = Brand<string, 'ClassId'>;
export const ClassId = {
  of: (value: string): ClassId => parseIdentifier<'ClassId'>(value),
};

export type StudentId = Brand<string, 'StudentId'>;
export const StudentId = {
  of: (value: string): StudentId => parseIdentifier<'StudentId'>(value),
};

export type TermId = Brand<string, 'TermId'>;
export const TermId = {
  of: (value: string): TermId => parseIdentifier<'TermId'>(value),
};

/** Um membro do módulo `members`, só pelo id (a EBD nunca copia os dados dele, ADR 0025, item 2). */
export type MemberRef = Brand<string, 'MemberRef'>;
export const MemberRef = {
  of: (value: string): MemberRef => parseIdentifier<'MemberRef'>(value),
};

export type LessonId = Brand<string, 'LessonId'>;
export const LessonId = {
  of: (value: string): LessonId => parseIdentifier<'LessonId'>(value),
};

export type CashEntryId = Brand<string, 'CashEntryId'>;
export const CashEntryId = {
  of: (value: string): CashEntryId => parseIdentifier<'CashEntryId'>(value),
};

export type MagazineMovementId = Brand<string, 'MagazineMovementId'>;
export const MagazineMovementId = {
  of: (value: string): MagazineMovementId =>
    parseIdentifier<'MagazineMovementId'>(value),
};
