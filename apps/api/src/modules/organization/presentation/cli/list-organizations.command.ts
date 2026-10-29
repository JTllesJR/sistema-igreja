import type { CliIo } from '../../../../shared/presentation/cli-io.js';
import type { ListOrganizationsUseCase } from '../../application/list-organizations.use-case.js';

/**
 * Comando do operador: lista as igrejas (id e nome), uma por linha, separadas por TAB, para ler e para usar em scripts
 * (o id vai no `create-administrator --organization`). Só leitura.
 */
export async function listOrganizationsCommand(
  args: string[],
  useCase: Pick<ListOrganizationsUseCase, 'execute'>,
  io: CliIo,
): Promise<number> {
  if (args.includes('--help')) {
    io.out('Uso: pnpm cli list-organizations');
    io.out('');
    io.out(
      'Lista as igrejas do sistema: id e nome, separados por TAB, uma por linha.',
    );
    return 0;
  }
  if (args.length > 0) {
    io.err(`Opção desconhecida: ${args.join(' ')}`);
    return 2;
  }
  const organizations = await useCase.execute();
  if (organizations.length === 0) io.err('Nenhuma igreja cadastrada.');
  for (const o of organizations) io.out(`${o.id}\t${o.name}`);
  return 0;
}
