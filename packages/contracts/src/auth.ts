import { z } from 'zod';

/**
 * Contratos de autenticação (ADR 0010 e 0011). A API valida a entrada e produz a saída com estes schemas;
 * a web usa os mesmos para validar e tipar.
 *
 * O token de renovação NÃO aparece aqui: ele vai e volta num cookie `httpOnly`, fora do alcance do JavaScript da página.
 */

// Limites só para barrar entrada absurda (o corpo já é limitado a 100 kb). A política de senha de verdade (10 a 128
// caracteres) fica no domínio; no login, senha fora da política é "credenciais inválidas", sem dar pistas.
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 256;

export const loginRequestSchema = z.object({
  email: z.string().min(1).max(MAX_EMAIL_LENGTH),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  newPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

/** Um papel do usuário; `congregationId` nulo significa "a igreja toda". */
export const assignedRoleSchema = z.object({
  roleId: z.string(),
  roleName: z.string(),
  isSystem: z.boolean(),
  /** `modulo:acao` ou `*` (tudo). Serve para a interface esconder o que a pessoa não pode usar; quem decide é a API. */
  permissions: z.array(z.string()),
  congregationId: z.string().nullable(),
});

/** Quem está logado. Nunca inclui hash de senha nem dados de segurança. */
export const currentUserSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  email: z.string(),
  /** Nulo até a pessoa informar o nome (a tela usa o e-mail e pede o nome em "Minha conta"). */
  name: z.string().nullable(),
  /** Entrou com senha temporária: até trocá-la, a API só atende `/auth/*` (a web leva à tela de troca). */
  mustChangePassword: z.boolean(),
  /** Ainda não concluiu nem pulou o tutorial de primeiro acesso (ADR 0030): a web o abre sozinha, depois da troca de senha. */
  tutorialPending: z.boolean(),
  roles: z.array(assignedRoleSchema),
  /** A ficha de membro desta pessoa (ADR 0026), ou null. */
  memberId: z.string().nullable(),
  /** O arquivo da foto de perfil (ADR 0029), ou null (a tela mostra as iniciais). Muda a cada troca. */
  photoId: z.string().nullable(),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;

/** O token de acesso fica só em memória no navegador; `accessTokenExpiresAt` permite renová-lo antes de vencer. */
export const accessTokenResponseSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAt: z.iso.datetime(),
});
export type AccessTokenResponse = z.infer<typeof accessTokenResponseSchema>;

export const loginResponseSchema = accessTokenResponseSchema.extend({
  user: currentUserSchema,
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

/** Mudar o próprio nome ("Minha conta"). A regra (2 a 120 caracteres) fica no domínio. */
export const changeOwnNameRequestSchema = z.object({
  name: z.string().max(200),
});
export type ChangeOwnNameRequest = z.infer<typeof changeOwnNameRequestSchema>;
