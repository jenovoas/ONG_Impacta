import {
  Injectable,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CreateDemoRequestDto } from './dto/create-demo-request.dto';

@Injectable()
export class DemoRequestsService {
  constructor(private prisma: DatabaseService) {}

  async create(dto: CreateDemoRequestDto) {
    const organizationId = await this.resolveDefaultOrganizationId();

    // Reject obviously-spammy submissions (scoped per organization)
    const dup = await this.prisma.demoRequest.findFirst({
      where: {
        email: dto.email,
        organizationId,
        createdAt: { gte: new Date(Date.now() - 5 * 60 * 1000) }, // last 5 min
      },
    });
    if (dup) {
      throw new BadRequestException('Duplicate submission within 5 minutes');
    }

    const created = await this.prisma.demoRequest.create({
      data: {
        organizationId,
        name: dto.name,
        email: dto.email,
        org: dto.org,
        phone: dto.phone ?? null,
        message: dto.message ?? null,
      },
    });

    return { id: created.id, status: created.status };
  }

  async findAll(orgId: string) {
    return this.prisma.demoRequest.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async resolveDefaultOrganizationId(): Promise<string> {
    const configuredSlug = process.env.DEMO_REQUESTS_ORGANIZATION_SLUG?.trim();
    const preferredSlug = configuredSlug || 'impacta';

    const preferred = await this.prisma.organization.findFirst({
      where: { slug: preferredSlug },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (preferred) return preferred.id;

    // Si el slug por defecto no existe y no fue configurado explícitamente,
    // se usa la organización más antigua como destino de la landing pública.
    if (!configuredSlug) {
      const fallback = await this.prisma.organization.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (fallback) return fallback.id;
    }

    throw new ServiceUnavailableException(
      'No hay organización configurada para recibir solicitudes de demo',
    );
  }
}
