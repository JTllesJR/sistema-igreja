import { z } from 'zod';

/**
 * Contratos da agenda (módulo `calendar`, ADR 0024). Data e hora são "de parede", sem fuso: "AAAA-MM-DDThh:mm". As regras
 * de verdade (fim depois do início, duração, "até" depois do início, data de ocorrência válida) ficam no domínio, que
 * responde 422 com a mensagem; aqui só o formato.
 */

export const EVENT_CATEGORIES = [
  'WORSHIP',
  'MEETING',
  'REHEARSAL',
  'CONFERENCE',
  'CELEBRATION',
  'SUNDAY_SCHOOL',
  'OTHER',
] as const;
export const eventCategorySchema = z.enum(EVENT_CATEGORIES);
export type EventCategory = z.infer<typeof eventCategorySchema>;

export const EVENT_STATUSES = [
  'PLANNED',
  'CONFIRMED',
  'POSTPONED',
  'CANCELLED',
  'DONE',
] as const;
export const eventStatusSchema = z.enum(EVENT_STATUSES);
export type EventStatus = z.infer<typeof eventStatusSchema>;

export const RECURRENCE_FREQUENCIES = ['WEEKLY', 'MONTHLY', 'YEARLY'] as const;
export const recurrenceFrequencySchema = z.enum(RECURRENCE_FREQUENCIES);
export type RecurrenceFrequency = z.infer<typeof recurrenceFrequencySchema>;

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Use AAAA-MM-DDThh:mm.');
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.');
const text = (max: number) => z.string().max(max);

export const recurrenceSchema = z.object({
  frequency: recurrenceFrequencySchema,
  /** Último dia possível (inclusive); `null` = sem fim. */
  until: isoDate.nullable(),
});
export type RecurrenceView = z.infer<typeof recurrenceSchema>;

/** Cadastrar ou alterar um evento (a série inteira, se ele se repete). */
export const eventRequestSchema = z.object({
  congregationId: z.uuid(),
  title: text(200),
  description: text(4000).nullable(),
  location: text(200).nullable(),
  responsible: text(200).nullable(),
  department: text(200).nullable(),
  category: eventCategorySchema,
  isPublic: z.boolean(),
  status: eventStatusSchema,
  start: localDateTime,
  end: localDateTime,
  recurrence: recurrenceSchema.nullable(),
});
export type EventRequest = z.infer<typeof eventRequestSchema>;

/** Mudar uma ocorrência de um evento repetido (outro horário, local ou situação; Cancelado = "cancelar só esta"). */
export const occurrenceChangeRequestSchema = z.object({
  start: localDateTime,
  end: localDateTime,
  location: text(200).nullable(),
  status: eventStatusSchema,
});
export type OccurrenceChangeRequest = z.infer<
  typeof occurrenceChangeRequestSchema
>;

export const occurrenceOverrideSchema = occurrenceChangeRequestSchema.extend({
  /** A data ORIGINAL da ocorrência (a chave da exceção). */
  date: isoDate,
});

export const calendarEventSchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  responsible: z.string().nullable(),
  department: z.string().nullable(),
  category: eventCategorySchema,
  isPublic: z.boolean(),
  status: eventStatusSchema,
  start: localDateTime,
  end: localDateTime,
  recurrence: recurrenceSchema.nullable(),
  overrides: z.array(occurrenceOverrideSchema),
  /** Quem pediu pode alterar e excluir este evento (a tela mostra ou esconde os botões a partir daqui). */
  canEdit: z.boolean(),
});
export type CalendarEventView = z.infer<typeof calendarEventSchema>;

/** Uma ocorrência na agenda: o evento já com a exceção aplicada, se houver. */
export const occurrenceSchema = z.object({
  eventId: z.uuid(),
  /** A data original (a chave para mudar só esta ocorrência). */
  date: isoDate,
  congregationId: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  responsible: z.string().nullable(),
  department: z.string().nullable(),
  category: eventCategorySchema,
  isPublic: z.boolean(),
  status: eventStatusSchema,
  start: localDateTime,
  end: localDateTime,
  recurring: z.boolean(),
  overridden: z.boolean(),
});
export type Occurrence = z.infer<typeof occurrenceSchema>;

/** A agenda de um período e a resposta da checagem de conflitos. */
export const occurrenceListSchema = z.array(occurrenceSchema);

/** Dias inclusive; no máximo um pouco mais de um ano (o relatório anual). Sem congregação = todas que o usuário vê. */
export const occurrencesQuerySchema = z.object({
  from: isoDate,
  to: isoDate,
  congregationId: z.uuid().optional(),
  category: eventCategorySchema.optional(),
  department: text(200).optional(),
});
export type OccurrencesQuery = z.infer<typeof occurrencesQuerySchema>;

/** "Tem conflito de local?" antes de salvar (AGE-04): avisa, não impede. */
export const conflictCheckRequestSchema = z.object({
  congregationId: z.uuid(),
  location: text(200).nullable(),
  start: localDateTime,
  end: localDateTime,
  recurrence: recurrenceSchema.nullable(),
  /** Ao alterar um evento, ele mesmo não conta como conflito. */
  excludeEventId: z.uuid().nullable(),
});
export type ConflictCheckRequest = z.infer<typeof conflictCheckRequestSchema>;
