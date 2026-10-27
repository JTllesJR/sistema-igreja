import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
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
