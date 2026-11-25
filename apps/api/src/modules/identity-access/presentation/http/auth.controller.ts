import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  type AccessTokenResponse,
  type ChangeOwnNameRequest,
  type ChangePasswordRequest,
  changeOwnNameRequestSchema,
  changePasswordRequestSchema,
  type CurrentUser,
  type LoginRequest,
  loginRequestSchema,
  type LoginResponse,
  accessTokenResponseSchema,
  currentUserSchema,
  loginResponseSchema,
} from '@igreja/contracts';
import type { Request, Response } from 'express';
import { ENV } from '../../../../platform/config/config.module.js';
import type { Env } from '../../../../platform/config/env.js';
import {
  AllowWhenPasswordChangePending,
  CurrentContext,
  Public,
} from '../../../../platform/http/access-control.js';
import { ZodValidationPipe } from '../../../../platform/http/zod-validation.pipe.js';
import type { RequestContext } from '../../../../shared/application/request-context.js';
import { AuthenticateUseCase } from '../../application/authenticate.use-case.js';
import { ChangeOwnNameUseCase } from '../../application/change-own-name.use-case.js';
import { MarkTutorialSeenUseCase } from '../../application/mark-tutorial-seen.use-case.js';
import {
  ChangeOwnPhotoUseCase,
  RemoveOwnPhotoUseCase,
} from '../../application/profile-photo.use-cases.js';
import { MAX_PHOTO_BYTES } from '../../domain/profile-photo.js';
import { ValidationError } from '../../../../shared/domain/domain-error.js';
import { ChangeOwnPasswordUseCase } from '../../application/change-own-password.use-case.js';
import { GetCurrentUserUseCase } from '../../application/get-current-user.use-case.js';
import { LogoutUseCase } from '../../application/logout.use-case.js';
import { RefreshSessionUseCase } from '../../application/refresh-session.use-case.js';
import {
  SessionInvalidError,
  SessionReuseDetectedError,
} from '../../domain/errors.js';
import type { SessionId } from '../../domain/ids.js';
import { CurrentSessionId } from './authenticated-request.js';
import {
  clearRefreshCookie,
  readRefreshToken,
  setRefreshCookie,
} from './refresh-cookie.js';
import { ApiDoc } from '../../../../platform/openapi/api-doc.decorator.js';

const MINUTE_MS = 60_000;
// Limites por IP e por rota, MAIS APERTADOS que o global (ADR 0011, seção 7); somam-se ao bloqueio por conta
// (5 falhas, ADR 0010), que não depende de IP. Quem passa do limite recebe 429.
const LOGIN_LIMIT = { default: { limit: 10, ttl: MINUTE_MS } };
const REFRESH_LIMIT = { default: { limit: 30, ttl: MINUTE_MS } };
const PASSWORD_LIMIT = { default: { limit: 10, ttl: MINUTE_MS } };

/**
 * Adaptador HTTP do login (ADR 0011). Só traduz: valida a entrada, chama o caso de uso e devolve JSON. O token de
 * acesso vai no corpo (o navegador o guarda só em memória); o de renovação vai SOMENTE no cookie `httpOnly`.
 */
@Controller('auth')
export class AuthController {
  private readonly secureCookie: boolean;

  constructor(
    @Inject(AuthenticateUseCase)
    private readonly authenticate: AuthenticateUseCase,
    @Inject(RefreshSessionUseCase)
    private readonly refreshSession: RefreshSessionUseCase,
    @Inject(LogoutUseCase) private readonly logoutUseCase: LogoutUseCase,
    @Inject(GetCurrentUserUseCase)
    private readonly currentUser: GetCurrentUserUseCase,
    @Inject(ChangeOwnPasswordUseCase)
    private readonly changePassword: ChangeOwnPasswordUseCase,
    @Inject(ChangeOwnNameUseCase)
    private readonly changeName: ChangeOwnNameUseCase,
    @Inject(ChangeOwnPhotoUseCase)
    private readonly changePhoto: ChangeOwnPhotoUseCase,
    @Inject(RemoveOwnPhotoUseCase)
    private readonly removePhoto: RemoveOwnPhotoUseCase,
    @Inject(MarkTutorialSeenUseCase)
    private readonly markTutorialSeen: MarkTutorialSeenUseCase,
    @Inject(ENV) env: Env,
  ) {
    this.secureCookie = env.NODE_ENV !== 'development';
  }

  // `no-store`: resposta com token nunca deve ficar em cache de navegador ou proxy.
  @Public()
  @Throttle(LOGIN_LIMIT)
  @ApiDoc({
    summary: 'Entra no sistema com e-mail e senha.',
    description:
      'Devolve o token de acesso (curto) e grava o token de renovação em cookie `httpOnly`. Bloqueia a conta após 5 falhas.',
    response: loginResponseSchema,
  })
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(
    @Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    const result = await this.authenticate.execute(body);

    setRefreshCookie(
      response,
      result.refreshToken,
      result.refreshTokenExpiresAt,
      this.secureCookie,
    );
    return {
      accessToken: result.accessToken,
      accessTokenExpiresAt: result.accessTokenExpiresAt.toISOString(),
      user: result.user,
    };
  }

  @Public()
  @Throttle(REFRESH_LIMIT)
  @ApiDoc({
    summary: 'Renova o token de acesso usando o cookie de renovação.',
    description:
      'Cada renovação troca o cookie (rotação). Reusar um cookie antigo revoga a sessão inteira.',
    response: accessTokenResponseSchema,
  })
  @Post('refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccessTokenResponse> {
    const refreshToken = readRefreshToken(request);
    if (!refreshToken) throw new SessionInvalidError();

    try {
      const tokens = await this.refreshSession.execute({ refreshToken });
      setRefreshCookie(
        response,
        tokens.refreshToken,
        tokens.refreshTokenExpiresAt,
        this.secureCookie,
      );
      return {
        accessToken: tokens.accessToken,
        accessTokenExpiresAt: tokens.accessTokenExpiresAt.toISOString(),
      };
    } catch (error) {
      // Cookie que não serve mais (expirado, revogado, reusado) só atrapalha: apaga, para o navegador parar de enviá-lo.
      if (
        error instanceof SessionInvalidError ||
        error instanceof SessionReuseDetectedError
      ) {
        clearRefreshCookie(response, this.secureCookie);
      }
      throw error;
    }
  }

  // Pública porque quem sai pode estar com o token de acesso vencido; a prova de quem é está no cookie.
  // Idempotente: sem cookie ou com cookie desconhecido, responde 204 do mesmo jeito.
  @Public()
  @ApiDoc({
    summary: 'Encerra a sessão atual.',
    description:
      'Idempotente: sem cookie ou com cookie desconhecido, responde 204 do mesmo jeito.',
    response: null,
  })
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = readRefreshToken(request);
    if (refreshToken) await this.logoutUseCase.execute({ refreshToken });
    clearRefreshCookie(response, this.secureCookie);
  }

  // Liberada com a troca pendente: a web precisa saber quem é e que a troca é obrigatória.
  @AllowWhenPasswordChangePending()
  @ApiDoc({
    summary: 'Devolve quem está logado, com papéis e permissões.',
    response: currentUserSchema,
  })
  @Get('me')
  me(@CurrentContext() context: RequestContext): Promise<CurrentUser> {
    return this.currentUser.execute(context);
  }

  @ApiDoc({
    summary: 'Muda o próprio nome (como a pessoa aparece nas telas).',
    description:
      'De 2 a 120 caracteres. A trilha registra a mudança, nunca o nome. Devolve o usuário atual já com o nome novo.',
    response: currentUserSchema,
  })
  @Patch('me')
  renameMe(
    @CurrentContext() context: RequestContext,
    @Body(new ZodValidationPipe(changeOwnNameRequestSchema))
    body: ChangeOwnNameRequest,
  ): Promise<CurrentUser> {
    return this.changeName.execute(context, { name: body.name });
  }

  @ApiDoc({
    summary:
      'Marca o tutorial de primeiro acesso como visto (concluído ou pulado).',
    description:
      'Depois disso a tela não abre mais o tutorial sozinha, em nenhum aparelho (ADR 0030). Chamar de novo não muda nada.',
    response: currentUserSchema,
  })
  @Post('me/tutorial')
  @HttpCode(200)
  seeTutorial(@CurrentContext() context: RequestContext): Promise<CurrentUser> {
    return this.markTutorialSeen.execute(context);
  }

  // multipart/form-data, campo `photo`. O multer guarda em memória e corta em 2 MB (413) antes de ler o resto; o tipo
  // de verdade é conferido pelo domínio na assinatura dos bytes (ADR 0029).
  @ApiDoc({
    summary: 'Envia ou troca a própria foto de perfil.',
    description:
      'Corpo multipart/form-data com o arquivo no campo `photo`: JPEG, PNG ou WebP (pelos bytes, não pela extensão), até 2 MB. A foto anterior é apagada. Devolve o usuário atual com o `photoId` novo.',
    response: currentUserSchema,
  })
  @Put('me/photo')
  @UseInterceptors(
    FileInterceptor('photo', {
      // Só o arquivo: sem `fields: 0`, o multer aceitaria milhares de campos de texto de 1 MB na memória.
      limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0, parts: 1 },
    }),
  )
  replaceMyPhoto(
    @CurrentContext() context: RequestContext,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ): Promise<CurrentUser> {
    if (!file) throw new ValidationError('photo', 'Escolha uma foto.');
    return this.changePhoto.execute(context, {
      bytes: new Uint8Array(file.buffer),
    });
  }

  @ApiDoc({
    summary: 'Tira a própria foto de perfil.',
    description: 'Idempotente: sem foto, responde 204 do mesmo jeito.',
    response: null,
  })
  @Delete('me/photo')
  @HttpCode(204)
  async removeMyPhoto(
    @CurrentContext() context: RequestContext,
  ): Promise<void> {
    await this.removePhoto.execute(context);
  }

  // Liberada com a troca pendente: é justamente o que a pessoa precisa fazer.
  @AllowWhenPasswordChangePending()
  @Throttle(PASSWORD_LIMIT)
  @ApiDoc({
    summary: 'Troca a própria senha.',
    description: 'Exige a senha atual e encerra as outras sessões.',
    response: null,
  })
  @Post('change-password')
  @HttpCode(204)
  async changeOwnPassword(
    @CurrentContext() context: RequestContext,
    @CurrentSessionId() sessionId: SessionId,
    @Body(new ZodValidationPipe(changePasswordRequestSchema))
    body: ChangePasswordRequest,
  ): Promise<void> {
    await this.changePassword.execute(context, {
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      currentSessionId: sessionId,
    });
  }
}
