import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type CreateUserRequest,
  createUserRequestSchema,
  type LinkMemberRequest,
  linkMemberRequestSchema,
  type RoleAssignmentRequest,
  roleAssignmentRequestSchema,
  type TemporaryPasswordResponse,
  type UserDirectoryEntry,
  type UserDirectoryQuery,
  type UserSummary,
  temporaryPasswordResponseSchema,
  userDirectoryEntrySchema,
  userDirectoryQuerySchema,
  userSummarySchema,
} from '@igreja/contracts';
import { z } from 'zod';
import {
  CurrentContext,
  RequirePermission,
} from '../../../../platform/http/access-control.js';
import { ZodValidationPipe } from '../../../../platform/http/zod-validation.pipe.js';
import type { RequestContext } from '../../../../shared/application/request-context.js';
import { ACCESS_MANAGE_USERS } from '../../access.permissions.js';
import { AssignRoleUseCase } from '../../application/assign-role.use-case.js';
import { CreateUserUseCase } from '../../application/create-user.use-case.js';
import { DisableUserUseCase } from '../../application/disable-user.use-case.js';
import { EnableUserUseCase } from '../../application/enable-user.use-case.js';
import { LinkMemberUseCase } from '../../application/link-member.use-case.js';
import { ListUsersUseCase } from '../../application/list-users.use-case.js';
import { ResetPasswordUseCase } from '../../application/reset-password.use-case.js';
import { ResolveUserDirectoryUseCase } from '../../application/resolve-user-directory.use-case.js';
import type { AccessPolicy } from '../../domain/access-policy.js';
import { CurrentPolicy } from './authenticated-request.js';
import { userDirectoryAccessFrom } from './user-directory-access.factory.js';
import { GetUserPhotoUseCase } from '../../application/profile-photo.use-cases.js';
import { RevokeRoleUseCase } from '../../application/revoke-role.use-case.js';
import { ApiDoc } from '../../../../platform/openapi/api-doc.decorator.js';

/** Identificador na URL: texto fora do formato é 400, sem chegar ao domínio. */
const idPipe = new ZodValidationPipe(z.uuid());

/** Gerir usuários mexe nas pessoas da igreja inteira: um papel só de uma congregação não basta (ADR 0014). */
const MANAGE = { organizationWide: true };

/**
 * Adaptador HTTP da administração de usuários (UC-02/03, versão enxuta do ADR 0014). A igreja vem do token; o `:id`
 * escolhe QUAL usuário DA igreja de quem pede: usuário de outra igreja responde 404 (ADR 0003). As ações que mudam
 * algo devolvem o usuário atualizado, para a tela atualizar a lista sem outra consulta.
 */
@Controller('users')
export class UsersController {
  constructor(
    @Inject(ListUsersUseCase) private readonly list: ListUsersUseCase,
    @Inject(AssignRoleUseCase) private readonly assign: AssignRoleUseCase,
    @Inject(RevokeRoleUseCase) private readonly revoke: RevokeRoleUseCase,
    @Inject(DisableUserUseCase) private readonly disable: DisableUserUseCase,
    @Inject(EnableUserUseCase) private readonly enable: EnableUserUseCase,
    @Inject(LinkMemberUseCase) private readonly linkMember: LinkMemberUseCase,
    @Inject(CreateUserUseCase) private readonly create: CreateUserUseCase,
    @Inject(ResetPasswordUseCase) private readonly reset: ResetPasswordUseCase,
    @Inject(ResolveUserDirectoryUseCase)
    private readonly directory: ResolveUserDirectoryUseCase,
    @Inject(GetUserPhotoUseCase) private readonly photo: GetUserPhotoUseCase,
  ) {}

  // SEM `@RequirePermission` de propósito (ADR 0029): a foto aparece no menu e na lista para quem está logado na MESMA
  // igreja. `no-cache`: o navegador pode guardar, mas confere antes de reusar (a tela já usa o `photoId` como chave).
  @ApiDoc({
    summary: 'Devolve a foto de perfil de um usuário da igreja.',
    description:
      'Os bytes da imagem (JPEG, PNG ou WebP). 404 se o usuário não tem foto ou é de outra igreja.',
    response: z.string().meta({ format: 'binary' }),
    contentType: 'image/*',
  })
  @Get(':id/photo')
  @Header('Cache-Control', 'private, no-cache')
  async getPhoto(
    @CurrentContext() context: RequestContext,
    @Param('id', idPipe) id: string,
  ): Promise<StreamableFile> {
    const photo = await this.photo.execute(context, id);
    return new StreamableFile(photo.bytes, { type: photo.contentType });
  }

  // SEM `@RequirePermission` de propósito (ADR 0020): basta estar logado, e o caso de uso confere se a pessoa tem ALGUMA das
  // permissões que mostram ids de usuário (financeiro, aprovações, trilha, administração). Uma permissão só não serve: o guard
  // exige exatamente uma, e este diretório atende a vários papéis.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiDoc({
    summary: 'Troca ids de usuário por e-mails (só os ids pedidos).',
    description:
      'Para as telas do financeiro e da trilha mostrarem QUEM pediu, aprovou ou fez algo. Não é uma lista de usuários: ' +
      'só os ids informados (até 50), só da sua igreja; id desconhecido ou de outra igreja não aparece. Exige alguma de: ' +
      '`finance:read`, `finance:approve`, `audit:read` ou `access:manage-users`.',
    response: z.array(userDirectoryEntrySchema),
  })
  @Get('directory')
  resolveDirectory(
    @CurrentContext() context: RequestContext,
    @CurrentPolicy() policy: AccessPolicy,
    @Query(new ZodValidationPipe(userDirectoryQuerySchema))
    query: UserDirectoryQuery,
  ): Promise<UserDirectoryEntry[]> {
    return this.directory.execute(
      context,
      userDirectoryAccessFrom(policy),
      query,
    );
  }

  @RequirePermission(ACCESS_MANAGE_USERS, MANAGE)
  @ApiDoc({
    summary: 'Lista os usuários da igreja.',
    response: z.array(userSummarySchema),
  })
  @Get()
  findAll(@CurrentContext() context: RequestContext): Promise<UserSummary[]> {
    return this.list.execute(context);
  }

  // `no-store`: a resposta traz a senha temporária, que não pode ficar em cache de navegador nem de proxy.
  @RequirePermission(ACCESS_MANAGE_USERS, MANAGE)
  @Header('Cache-Control', 'no-store')
  @ApiDoc({
    summary: 'Cria um usuário com senha temporária.',
    description:
      'A senha temporária aparece UMA vez, na resposta; o usuário precisa trocá-la no primeiro acesso.',
    response: temporaryPasswordResponseSchema,
  })
  @Post()
  createUser(
    @CurrentContext() context: RequestContext,
    @Body(new ZodValidationPipe(createUserRequestSchema))
    body: CreateUserRequest,
  ): Promise<TemporaryPasswordResponse> {
    return this.create.execute(context, body);
  }

  @RequirePermission(ACCESS_MANAGE_USERS, MANAGE)
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Redefine a senha do usuário para uma temporária.',
    description:
      'Encerra as sessões do usuário. A senha temporária aparece UMA vez.',
    response: temporaryPasswordResponseSchema,
  })
  @Post(':id/reset-password')
  resetPassword(
    @CurrentContext() context: RequestContext,
    @Param('id', idPipe) id: string,
  ): Promise<TemporaryPasswordResponse> {
    return this.reset.execute(context, { userId: id });
  }

  @RequirePermission(ACCESS_MANAGE_USERS, MANAGE)
  @HttpCode(200)
  @ApiDoc({
    summary: 'Atribui um papel ao usuário, na igreja toda ou numa congregação.',
    response: userSummarySchema,
  })
  @Post(':id/assignments')
  assignRole(
    @CurrentContext() context: RequestContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(roleAssignmentRequestSchema))
    body: RoleAssignmentRequest,
  ): Promise<UserSummary> {
    return this.assign.execute(context, { userId: id, ...body });
  }

  // POST e não DELETE: a congregação pode ser nula (igreja toda), e uma chave composta com nulo não cabe bem na URL.
  @RequirePermission(ACCESS_MANAGE_USERS, MANAGE)
  @HttpCode(200)
  @ApiDoc({
    summary: 'Remove um papel do usuário.',
    description: 'Recusa tirar o papel do ÚNICO Administrador ativo.',
    response: userSummarySchema,
  })
  @Post(':id/assignments/revoke')
  revokeRole(
    @CurrentContext() context: RequestContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(roleAssignmentRequestSchema))
    body: RoleAssignmentRequest,
  ): Promise<UserSummary> {
    return this.revoke.execute(context, { userId: id, ...body });
  }

  @RequirePermission(ACCESS_MANAGE_USERS, MANAGE)
  @HttpCode(200)
  @ApiDoc({
    summary: 'Desativa o usuário (encerra as sessões).',
    description: 'Recusa desativar o ÚNICO Administrador ativo.',
    response: userSummarySchema,
  })
  @Post(':id/disable')
  disableUser(
    @CurrentContext() context: RequestContext,
    @Param('id', idPipe) id: string,
  ): Promise<UserSummary> {
    return this.disable.execute(context, { userId: id });
  }

  @RequirePermission(ACCESS_MANAGE_USERS, MANAGE)
  @HttpCode(200)
  @ApiDoc({
    summary: 'Reativa o usuário.',
    response: userSummarySchema,
  })
  @Post(':id/enable')
  enableUser(
    @CurrentContext() context: RequestContext,
    @Param('id', idPipe) id: string,
  ): Promise<UserSummary> {
    return this.enable.execute(context, { userId: id });
  }

  @RequirePermission(ACCESS_MANAGE_USERS, MANAGE)
  @ApiDoc({
    summary: 'Liga a conta a uma ficha de membro, ou desliga (memberId nulo).',
    description:
      'O membro tem de ser desta igreja (422) e não pode estar ligado a outra conta (409). ADR 0026.',
    response: userSummarySchema,
  })
  @Put(':id/member')
  changeMember(
    @CurrentContext() context: RequestContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(linkMemberRequestSchema))
    body: LinkMemberRequest,
  ): Promise<UserSummary> {
    return this.linkMember.execute(context, {
      userId: id,
      memberId: body.memberId,
    });
  }
}
