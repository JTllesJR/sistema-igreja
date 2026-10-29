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

// --- Caixa e revistas (fatia 3) ----------------------------------------------------------------------------------------

export const cashLineSchema = z.object({
  date: isoDate,
  /** OFFERING = as ofertas de um domingo fechado (calculadas, ADR 0025, item 5). */
  kind: z.enum(['OFFERING', 'INCOME', 'EXPENSE', 'REVERSAL']),
  description: z.string(),
  signedCents: z.number().int(),
  /** O lançamento avulso, para estornar; nulo nas ofertas do domingo. */
  entryId: z.uuid().nullable(),
  /** Já estornado: a tela não oferece estornar de novo. */
  reversed: z.boolean(),
  balanceCents: z.number().int(),
});
export type CashLine = z.infer<typeof cashLineSchema>;

export const cashSchema = z.object({
  congregationId: z.uuid(),
  balanceCents: z.number().int(),
  lines: z.array(cashLineSchema),
  canWrite: z.boolean(),
});
export type CashView = z.infer<typeof cashSchema>;

export const recordCashRequestSchema = z.object({
  congregationId: z.uuid(),
  direction: z.enum(['IN', 'OUT']),
  amountCents: z.number().int(),
  date: isoDate,
  description: text(300),
});
export type RecordCashRequest = z.infer<typeof recordCashRequestSchema>;

export const reverseCashRequestSchema = z.object({
  date: isoDate,
  reason: text(200),
});
export type ReverseCashRequest = z.infer<typeof reverseCashRequestSchema>;

export const magazineKindSchema = z.enum(['RECEIVED', 'DISTRIBUTED']);

export const magazinesQuerySchema = z.object({
  congregationId: z.uuid(),
  quarter: z.string().max(10),
});
export type MagazinesQuery = z.infer<typeof magazinesQuerySchema>;

export const magazinesSchema = z.object({
  quarter: z.string(),
  stock: z.array(
    z.object({
      title: z.string(),
      received: z.number().int(),
      distributed: z.number().int(),
      balance: z.number().int(),
    }),
  ),
  movements: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      kind: magazineKindSchema,
      classId: z.uuid().nullable(),
      quantity: z.number().int(),
      date: isoDate,
    }),
  ),
  canWrite: z.boolean(),
});
export type MagazinesView = z.infer<typeof magazinesSchema>;

export const recordMagazineRequestSchema = z.object({
  congregationId: z.uuid(),
  quarter: z.string().max(10),
  title: text(120),
  kind: magazineKindSchema,
  classId: z.uuid().nullable(),
  quantity: z.number().int(),
  date: isoDate,
});
export type RecordMagazineRequest = z.infer<typeof recordMagazineRequestSchema>;
