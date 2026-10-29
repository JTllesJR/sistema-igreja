import type { OrganizationRepository } from '../domain/organization.repository.js';

export interface OrganizationSummaryView {
  id: string;
  name: string;
}

/**
 * As igrejas do sistema, para o OPERADOR (linha de comando): é como ele descobre o id que o `create-administrator` pede.
 * Não há rota HTTP para isto: um usuário só enxerga a própria igreja (ADR 0003).
 */
export class ListOrganizationsUseCase {
  constructor(private readonly repository: OrganizationRepository) {}

  async execute(): Promise<OrganizationSummaryView[]> {
    return (await this.repository.listSummaries()).map((o) => ({
      id: o.id,
      name: o.name,
    }));
  }
}
