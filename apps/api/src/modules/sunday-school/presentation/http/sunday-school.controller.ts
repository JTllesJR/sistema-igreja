import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type CreateClassRequest,
  type CreateStudentRequest,
  type EndTermRequest,
  type MemberSearchQuery,
  type MoveStudentRequest,
  type SchoolClassView,
  type StartTermRequest,
  type StudentsQuery,
  type StudentView,
  type SundaySchoolScopeQuery,
  type TermView,
  type UpdateClassRequest,
  type UpdateGuestRequest,
  createClassRequestSchema,
  createStudentRequestSchema,
  endTermRequestSchema,
  memberPickListSchema,
  memberSearchQuerySchema,
  moveStudentRequestSchema,
  schoolClassListSchema,
  schoolClassSchema,
  startTermRequestSchema,
  studentListSchema,
  studentsQuerySchema,
  sundaySchoolCreatedSchema,
  sundaySchoolScopeQuerySchema,
  termListSchema,
  updateClassRequestSchema,
  updateGuestRequestSchema,
} from '@igreja/contracts';
import { z } from 'zod';
import {
  CurrentContext,
  RequirePermission,
} from '../../../../platform/http/access-control.js';
import { ZodValidationPipe } from '../../../../platform/http/zod-validation.pipe.js';
import { ApiDoc } from '../../../../platform/openapi/api-doc.decorator.js';
import type { RequestContext } from '../../../../shared/application/request-context.js';
// Só a API pública do módulo `identity-access` (ADR 0001).
import {
  type AccessPolicy,
  CurrentPolicy,
} from '../../../identity-access/index.js';
import {
  AnonymizeStudentUseCase,
  CreateClassUseCase,
  CreateStudentUseCase,
  EndTermUseCase,
  ListClassesUseCase,
  ListStudentsUseCase,
  ListTermsUseCase,
  MoveStudentUseCase,
  SearchMembersUseCase,
  StartTermUseCase,
  UpdateClassUseCase,
  UpdateGuestUseCase,
} from '../../application/sunday-school.use-cases.js';
import {
  SUNDAY_SCHOOL_READ,
  SUNDAY_SCHOOL_WRITE,
} from '../../sunday-school.permissions.js';
import { sundaySchoolAccessFrom as accessOf } from './sunday-school-access.factory.js';

const idPipe = new ZodValidationPipe(z.uuid());

/**
 * Adaptador HTTP da EBD (ADR 0025). A igreja vem do token; o escopo de congregações vem da política do usuário. O que o
 * usuário não vê responde 404, igual a um inexistente.
 */
@Controller('sunday-school')
export class SundaySchoolController {
  constructor(
    @Inject(ListClassesUseCase)
    private readonly listClasses: ListClassesUseCase,
    @Inject(CreateClassUseCase)
    private readonly createClass: CreateClassUseCase,
    @Inject(UpdateClassUseCase)
    private readonly updateClass: UpdateClassUseCase,
    @Inject(ListStudentsUseCase)
    private readonly listStudents: ListStudentsUseCase,
    @Inject(CreateStudentUseCase)
    private readonly createStudent: CreateStudentUseCase,
    @Inject(UpdateGuestUseCase)
    private readonly updateGuest: UpdateGuestUseCase,
    @Inject(MoveStudentUseCase)
    private readonly moveStudent: MoveStudentUseCase,
    @Inject(AnonymizeStudentUseCase)
    private readonly anonymizeStudent: AnonymizeStudentUseCase,
    @Inject(SearchMembersUseCase)
    private readonly searchMembers: SearchMembersUseCase,
    @Inject(ListTermsUseCase) private readonly listTerms: ListTermsUseCase,
    @Inject(StartTermUseCase) private readonly startTerm: StartTermUseCase,
    @Inject(EndTermUseCase) private readonly endTerm: EndTermUseCase,
  ) {}

  // --- Classes ---

  @RequirePermission(SUNDAY_SCHOOL_READ)
  @ApiDoc({
    summary: 'As classes da EBD, nas congregações que o usuário vê.',
    response: schoolClassListSchema,
  })
  @Get('classes')
  classes(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(sundaySchoolScopeQuerySchema))
    query: SundaySchoolScopeQuery,
  ): Promise<SchoolClassView[]> {
    return this.listClasses.execute(context, accessOf(policy), query);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({ summary: 'Cadastra uma classe.', response: schoolClassSchema })
  @Post('classes')
  addClass(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(createClassRequestSchema))
    body: CreateClassRequest,
  ): Promise<SchoolClassView> {
    return this.createClass.execute(context, accessOf(policy), body);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Renomeia, arquiva ou reativa uma classe.',
    response: schoolClassSchema,
  })
  @Put('classes/:id')
  changeClass(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateClassRequestSchema))
    body: UpdateClassRequest,
  ): Promise<SchoolClassView> {
    return this.updateClass.execute(context, accessOf(policy), id, body);
  }

  // --- Alunos ---

  @RequirePermission(SUNDAY_SCHOOL_READ)
  @ApiDoc({
    summary: 'Os alunos (com as matrículas), em ordem de nome.',
    description:
      'Com `classId`, só os matriculados nela hoje. A leitura de nomes e telefones vai para a trilha de auditoria.',
    response: studentListSchema,
  })
  @Get('students')
  students(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(studentsQuerySchema)) query: StudentsQuery,
  ): Promise<StudentView[]> {
    return this.listStudents.execute(context, accessOf(policy), query);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Cadastra um aluno (membro ou não) já matriculado numa classe.',
    response: sundaySchoolCreatedSchema,
  })
  @Post('students')
  addStudent(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(createStudentRequestSchema))
    body: CreateStudentRequest,
  ): Promise<{ id: string }> {
    return this.createStudent.execute(context, accessOf(policy), body);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Corrige nome e telefone de um aluno que não é membro.',
    response: null,
  })
  @Put('students/:id')
  @HttpCode(204)
  async changeGuest(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateGuestRequestSchema))
    body: UpdateGuestRequest,
  ): Promise<void> {
    await this.updateGuest.execute(context, accessOf(policy), id, body);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Muda o aluno de classe, ou o tira da EBD (classId nulo).',
    response: null,
  })
  @Post('students/:id/enrollment')
  @HttpCode(204)
  async move(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(moveStudentRequestSchema))
    body: MoveStudentRequest,
  ): Promise<void> {
    await this.moveStudent.execute(context, accessOf(policy), id, body);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary:
      'Apaga nome e telefone de um aluno que não é membro (LGPD); a frequência fica.',
    response: null,
  })
  @Post('students/:id/anonymize')
  @HttpCode(204)
  async anonymize(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    await this.anonymizeStudent.execute(context, accessOf(policy), id);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary:
      'Busca mínima de membros (id e nome) da congregação, para escolher aluno, professor ou cargo.',
    response: memberPickListSchema,
  })
  @Get('members')
  members(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(memberSearchQuerySchema))
    query: MemberSearchQuery,
  ): Promise<{ id: string; fullName: string }[]> {
    return this.searchMembers.execute(context, accessOf(policy), query);
  }

  // --- Mandatos ---

  @RequirePermission(SUNDAY_SCHOOL_READ)
  @ApiDoc({
    summary: 'Os mandatos (cargos e professores), do mais antigo ao mais novo.',
    response: termListSchema,
  })
  @Get('terms')
  terms(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(sundaySchoolScopeQuerySchema))
    query: SundaySchoolScopeQuery,
  ): Promise<TermView[]> {
    return this.listTerms.execute(context, accessOf(policy), query);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Abre um mandato (cargo ou professor de uma classe).',
    description:
      'Recusa (422) se o cargo já estiver ocupado no período: encerre o anterior antes.',
    response: sundaySchoolCreatedSchema,
  })
  @Post('terms')
  start(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Body(new ZodValidationPipe(startTermRequestSchema))
    body: StartTermRequest,
  ): Promise<{ id: string }> {
    return this.startTerm.execute(context, accessOf(policy), body);
  }

  @RequirePermission(SUNDAY_SCHOOL_WRITE)
  @ApiDoc({
    summary: 'Encerra um mandato (a data é o último dia).',
    response: null,
  })
  @Post('terms/:id/end')
  @HttpCode(204)
  async end(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(endTermRequestSchema)) body: EndTermRequest,
  ): Promise<void> {
    await this.endTerm.execute(context, accessOf(policy), id, body);
  }
}
