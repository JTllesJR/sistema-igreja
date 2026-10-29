import { z } from 'zod';

/**
 * Contratos da EBD (módulo `sunday-school`, ADR 0025). Aqui só o formato; as regras (classe da congregação, membro da
 * congregação, mandatos que não se sobrepõem, datas de matrícula) ficam no domínio, que responde 422/404/403 com a mensagem.
 *
 * Nome e telefone de aluno que não é membro são dado pessoal (ADR 0006): a leitura da lista vai para a trilha.
 */

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.');
const text = (max: number) => z.string().max(max);

export const TERM_ROLES = [
  'SUPERINTENDENT_1',
  'SUPERINTENDENT_2',
  'SUPERINTENDENT_3',
  'SECRETARY',
  'TEACHER',
] as const;
export const termRoleSchema = z.enum(TERM_ROLES);
export type TermRole = z.infer<typeof termRoleSchema>;

export const sundaySchoolScopeQuerySchema = z.object({
  congregationId: z.uuid().optional(),
});
export type SundaySchoolScopeQuery = z.infer<
  typeof sundaySchoolScopeQuerySchema
>;

// --- Classes -----------------------------------------------------------------------------------------------------------

export const schoolClassSchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  name: z.string(),
  /** Arquivada = `false`: some do lançamento, fica nos relatórios antigos. */
  active: z.boolean(),
  canEdit: z.boolean(),
});
export type SchoolClassView = z.infer<typeof schoolClassSchema>;
export const schoolClassListSchema = z.array(schoolClassSchema);

export const createClassRequestSchema = z.object({
  congregationId: z.uuid(),
  name: text(100),
});
export type CreateClassRequest = z.infer<typeof createClassRequestSchema>;

export const updateClassRequestSchema = z.object({
  name: text(100),
  active: z.boolean(),
});
export type UpdateClassRequest = z.infer<typeof updateClassRequestSchema>;

// --- Alunos ------------------------------------------------------------------------------------------------------------

export const enrollmentSchema = z.object({
  classId: z.uuid(),
  from: isoDate,
  until: isoDate.nullable(),
});

export const studentSchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  kind: z.enum(['MEMBER', 'GUEST']),
  /** Membro anonimizado no cadastro de membros: `null`. */
  name: z.string().nullable(),
  memberId: z.uuid().nullable(),
  phone: z.string().nullable(),
  /** A classe atual (`null` = saiu da EBD). */
  classId: z.uuid().nullable(),
  enrollments: z.array(enrollmentSchema),
  canEdit: z.boolean(),
});
export type StudentView = z.infer<typeof studentSchema>;
export const studentListSchema = z.array(studentSchema);

export const studentsQuerySchema = sundaySchoolScopeQuerySchema.extend({
  classId: z.uuid().optional(),
});
export type StudentsQuery = z.infer<typeof studentsQuerySchema>;

/** Membro (`memberId`) OU não membro (`name` e, se quiser, `phone`). */
export const createStudentRequestSchema = z.object({
  congregationId: z.uuid(),
  classId: z.uuid(),
  from: isoDate,
  memberId: z.uuid().nullable(),
  name: text(200).nullable(),
  phone: text(30).nullable(),
});
export type CreateStudentRequest = z.infer<typeof createStudentRequestSchema>;

export const updateGuestRequestSchema = z.object({
  name: text(200),
  phone: text(30).nullable(),
});
export type UpdateGuestRequest = z.infer<typeof updateGuestRequestSchema>;

/** Mudar de classe a partir de `date`; `classId` nulo = sair da EBD (`date` é o último dia). */
export const moveStudentRequestSchema = z.object({
  classId: z.uuid().nullable(),
  date: isoDate,
});
export type MoveStudentRequest = z.infer<typeof moveStudentRequestSchema>;

export const sundaySchoolCreatedSchema = z.object({ id: z.uuid() });

export const memberSearchQuerySchema = z.object({
  congregationId: z.uuid(),
  search: text(100),
});
export type MemberSearchQuery = z.infer<typeof memberSearchQuerySchema>;
export const memberPickListSchema = z.array(
  z.object({ id: z.uuid(), fullName: z.string() }),
);

// --- Mandatos ----------------------------------------------------------------------------------------------------------

export const termSchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  role: termRoleSchema,
  memberId: z.uuid(),
  memberName: z.string().nullable(),
  /** Só de professor. */
  classId: z.uuid().nullable(),
  from: isoDate,
  /** `null` = vigente. */
  until: isoDate.nullable(),
  canEdit: z.boolean(),
});
export type TermView = z.infer<typeof termSchema>;
export const termListSchema = z.array(termSchema);

export const startTermRequestSchema = z.object({
  congregationId: z.uuid(),
  role: termRoleSchema,
  memberId: z.uuid(),
  classId: z.uuid().nullable(),
  from: isoDate,
  until: isoDate.nullable(),
});
export type StartTermRequest = z.infer<typeof startTermRequestSchema>;

export const endTermRequestSchema = z.object({ until: isoDate });
export type EndTermRequest = z.infer<typeof endTermRequestSchema>;

// --- Domingos (fatia 2) ------------------------------------------------------------------------------------------------

export const lessonStatusSchema = z.enum(['OPEN', 'CLOSED']);

export const lessonQuerySchema = z.object({ congregationId: z.uuid() });
export type LessonQuery = z.infer<typeof lessonQuerySchema>;

export const lessonSummarySchema = z.object({
  date: isoDate,
  status: lessonStatusSchema,
  classes: z.number().int(),
  present: z.number().int(),
  visitors: z.number().int(),
  offeringCents: z.number().int(),
});
export type LessonSummary = z.infer<typeof lessonSummarySchema>;
export const lessonSummaryListSchema = z.array(lessonSummarySchema);

const classRecordSchema = z.object({
  presentStudentIds: z.array(z.uuid()),
  visitors: z.number().int(),
  offeringCents: z.number().int(),
});

/** O domingo para lançar: a chamada (matriculados na data) e o que já foi lançado em cada classe. */
export const lessonSchema = z.object({
  date: isoDate,
  congregationId: z.uuid(),
  status: lessonStatusSchema,
  closedAt: z.iso.datetime().nullable(),
  reopenReason: z.string().nullable(),
  canWrite: z.boolean(),
  canClose: z.boolean(),
  classes: z.array(
    z.object({
      classId: z.uuid(),
      name: z.string(),
      students: z.array(
        z.object({ id: z.uuid(), name: z.string().nullable() }),
      ),
      record: classRecordSchema.nullable(),
    }),
  ),
});
export type LessonView = z.infer<typeof lessonSchema>;

/** Lançar (ou relançar) uma classe: quem veio, visitantes e oferta em centavos. A regra fica no domínio. */
export const recordClassRequestSchema = z.object({
  presentStudentIds: z.array(z.uuid()).max(1000),
  visitors: z.number().int(),
  offeringCents: z.number().int(),
});
export type RecordClassRequest = z.infer<typeof recordClassRequestSchema>;

export const reopenLessonRequestSchema = z.object({
  congregationId: z.uuid(),
  reason: text(500),
});
export type ReopenLessonRequest = z.infer<typeof reopenLessonRequestSchema>;

const classNumbersSchema = z.object({
  enrolled: z.number().int(),
  present: z.number().int(),
  absent: z.number().int(),
  visitors: z.number().int(),
  total: z.number().int(),
  offeringCents: z.number().int(),
});
export type ClassNumbers = z.infer<typeof classNumbersSchema>;

/** O Relatório Dominical (ADR 0025, item 8). O título com o nome da igreja é montado pela tela. */
export const lessonReportSchema = z.object({
  date: isoDate,
  congregationId: z.uuid(),
  status: lessonStatusSchema,
  officers: z.array(
    z.object({ role: termRoleSchema, memberName: z.string().nullable() }),
  ),
  classes: z.array(
    classNumbersSchema.extend({ classId: z.uuid(), name: z.string() }),
  ),
  total: classNumbersSchema,
  previous: z
    .object({
      date: isoDate,
      classes: z.array(classNumbersSchema.extend({ classId: z.uuid() })),
      total: classNumbersSchema,
    })
    .nullable(),
});
export type LessonReport = z.infer<typeof lessonReportSchema>;
