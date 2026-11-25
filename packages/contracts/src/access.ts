import { z } from 'zod';

/**
 * Contratos de papéis e usuários (módulo `identity-access`, ADR 0014).
 * O login e o usuário atual ficam em `auth.ts`.
 */

/** Um papel da igreja. `permissions` são textos `modulo:acao` (ou `*`, que concede tudo), em ordem alfabética. */
export const roleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** Papel de sistema: não pode ser editado nem excluído. */
  isSystem: z.boolean(),
  permissions: z.array(z.string()),
});
export type Role = z.infer<typeof roleSchema>;

/** Uma permissão que um papel personalizado pode receber, com o que ela deixa fazer (ADR 0019). */
export const permissionDefinitionSchema = z.object({
  key: z.string(),
  description: z.string(),
});
export type PermissionDefinition = z.infer<typeof permissionDefinitionSchema>;

// Limites só contra abuso; as regras de verdade (tamanho do nome, permissões válidas) ficam no domínio.
const permissionKeys = z.array(z.string().max(100)).max(100);

export const createRoleRequestSchema = z.object({
  name: z.string().max(200),
  permissions: permissionKeys,
});
export type CreateRoleRequest = z.infer<typeof createRoleRequestSchema>;

/** Campo ausente = manter. */
export const updateRoleRequestSchema = z.object({
  name: z.string().max(200).optional(),
  permissions: permissionKeys.optional(),
});
export type UpdateRoleRequest = z.infer<typeof updateRoleRequestSchema>;

/** Um papel atribuído a um usuário. `congregationId` nulo = vale para a igreja toda. */
export const userRoleSchema = z.object({
  roleId: z.uuid(),
  roleName: z.string(),
  congregationId: z.uuid().nullable(),
});
export type UserRole = z.infer<typeof userRoleSchema>;

/** Um usuário da igreja na tela de administração. Nunca traz hash de senha nem dados de bloqueio. */
export const userSummarySchema = z.object({
  id: z.uuid(),
  email: z.string(),
  /** Nulo para quem foi criado antes de o sistema guardar nomes: a tela mostra o e-mail. */
  name: z.string().nullable(),
  status: z.enum(['ACTIVE', 'DISABLED']),
  /** Instante do último login (ISO 8601) ou null se nunca entrou. */
  lastLoginAt: z.iso.datetime().nullable(),
  roles: z.array(userRoleSchema),
  /** O membro que esta pessoa é (ADR 0026), ou null se a conta não está ligada a uma ficha. */
  memberId: z.uuid().nullable(),
  /** A foto de perfil (ADR 0029), ou null; a tela a busca em `GET /users/:id/photo`. */
  photoId: z.uuid().nullable(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

/** O máximo de ids por consulta ao diretório de usuários. */
export const MAX_USER_DIRECTORY_IDS = 50;

/** `ids` separados por vírgula na URL (`?ids=a,b,c`). Fora do formato (ou acima do limite), 400. */
export const userDirectoryQuerySchema = z.object({
  ids: z
    .string()
    .max(2_000)
    .transform((raw) => raw.split(',').map((id) => id.trim()))
    .pipe(z.array(z.uuid()).min(1).max(MAX_USER_DIRECTORY_IDS)),
});
export type UserDirectoryQuery = z.infer<typeof userDirectoryQuerySchema>;

/**
 * Quem é este id, para as telas do financeiro e da trilha (ADR 0020). Só o essencial: sem papéis, sem datas, sem dados de
 * bloqueio.
 */
export const userDirectoryEntrySchema = z.object({
  id: z.uuid(),
  email: z.string(),
  /** Como a tela chama a pessoa; nulo = ainda sem nome (a tela usa o e-mail). */
  name: z.string().nullable(),
  /** `false` = conta desativada (a pessoa existiu, mas não entra mais). */
  active: z.boolean(),
});
export type UserDirectoryEntry = z.infer<typeof userDirectoryEntrySchema>;

/** Atribuir ou revogar um papel. `congregationId: null` = igreja toda. */
export const roleAssignmentRequestSchema = z.object({
  roleId: z.uuid(),
  congregationId: z.uuid().nullable(),
});
export type RoleAssignmentRequest = z.infer<typeof roleAssignmentRequestSchema>;

/** Criar um usuário: o e-mail, o primeiro papel e o escopo (`congregationId: null` = igreja toda). */
export const createUserRequestSchema = z.object({
  email: z.string().min(1).max(254),
  /** Obrigatório: as telas mostram as pessoas pelo nome. A regra (2 a 120 caracteres) fica no domínio. */
  name: z.string().max(200),
  roleId: z.uuid(),
  congregationId: z.uuid().nullable(),
  /** Opcional: a ficha de membro desta pessoa (ADR 0026). */
  memberId: z.uuid().nullable().optional(),
});
export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;

/**
 * Resposta de criar usuário e de redefinir senha. A senha temporária aparece UMA ÚNICA vez, aqui: o servidor guarda
 * só o hash. A pessoa será obrigada a trocá-la no primeiro acesso.
 */
export const temporaryPasswordResponseSchema = z.object({
  user: userSummarySchema,
  temporaryPassword: z.string(),
});
export type TemporaryPasswordResponse = z.infer<
  typeof temporaryPasswordResponseSchema
>;

/** Ligar a conta a uma ficha de membro, ou desligar com `null` (ADR 0026). */
export const linkMemberRequestSchema = z.object({
  memberId: z.uuid().nullable(),
});
export type LinkMemberRequest = z.infer<typeof linkMemberRequestSchema>;
