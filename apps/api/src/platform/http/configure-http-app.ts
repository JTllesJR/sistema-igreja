import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';
import helmet from 'helmet';
import type { Env } from '../config/env.js';
import { requestIdMiddleware } from './request-id.js';

/** Limite do corpo JSON (ADR 0011). Nenhuma tela do sistema envia nada parecido com isso; arquivos terão rota própria. */
const JSON_BODY_LIMIT = '100kb';
const IMPORT_BODY_LIMIT = '1mb';
/** Prefixo: casa também `/members/import/preview`. */
const IMPORT_PATH = '/members/import';

/**
 * Configuração HTTP que não pertence a nenhum módulo: identificador da requisição, cabeçalhos de segurança, CORS e
 * limite do corpo. Usada pelo `main.ts` e pelos testes de integração, para testar exatamente o que roda em produção.
 */
export function configureHttpApp(
  app: NestExpressApplication,
  env: Pick<Env, 'CORS_ORIGINS'>,
): void {
  app.use(requestIdMiddleware);
  app.use(helmet());

  app.enableCors({
    origin: env.CORS_ORIGINS,
    // O cookie de renovação só é enviado pelo navegador se a API aceitar credenciais (ADR 0011, seção 5).
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  });

  // Só a importação por planilha (até 500 linhas, ADR 0031) passa de 100 kb. Registrado ANTES do parser geral: o corpo
  // já lido aqui não é lido de novo por ele.
  app.use(IMPORT_PATH, json({ limit: IMPORT_BODY_LIMIT }));
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
}
