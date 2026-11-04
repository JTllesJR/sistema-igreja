import type { PrismaService } from '../../../platform/database/prisma.service.js';
import {
  CongregationId,
  type OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type {
  CongregationListing,
  CongregationSummary,
  OrganizationQueries,
} from '../application/organization-queries.js';

/** Consulta leve: não carrega o agregado inteiro, só pergunta se a linha existe. */
export class PrismaOrganizationQueries implements OrganizationQueries {
  constructor(private readonly prisma: PrismaService) {}

  async organizationExists(organizationId: OrganizationId): Promise<boolean> {
    const row = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    return row !== null;
  }

  async findCongregation(
    organizationId: OrganizationId,
    congregationId: CongregationId,
  ): Promise<CongregationSummary | null> {
    // O filtro por igreja está na própria consulta: id de outra igreja não acha nada.
    const row = await this.prisma.congregation.findFirst({
      where: { id: congregationId, organizationId },
      select: { id: true, status: true },
    });
    return row ? { id: CongregationId.of(row.id), status: row.status } : null;
  }

  async findHeadquarters(
    organizationId: OrganizationId,
  ): Promise<CongregationSummary | null> {
    // Só existe uma sede por igreja (índice parcial único, ADR 0009).
    const row = await this.prisma.congregation.findFirst({
      where: { organizationId, isHeadquarters: true },
      select: { id: true, status: true },
    });
    return row ? { id: CongregationId.of(row.id), status: row.status } : null;
  }

  async listCongregations(
    organizationId: OrganizationId,
  ): Promise<CongregationListing[]> {
    const rows = await this.prisma.congregation.findMany({
      where: { organizationId },
      select: { id: true, name: true, status: true, isHeadquarters: true },
    });
    return rows
      .map((r) => ({ ...r, id: CongregationId.of(r.id) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }
}
