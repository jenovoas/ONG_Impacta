import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../auth/decorators/current-user.decorator';
import { CreatePublicationDto } from './dto/create-publication.dto';
import { UpdatePublicationDto } from './dto/update-publication.dto';
import { ListPublicationsQueryDto } from './dto/list-publications-query.dto';

const publicationSelect = {
  id: true,
  organizationId: true,
  title: true,
  slug: true,
  summary: true,
  content: true,
  coverImageUrl: true,
  status: true,
  authorId: true,
  author: { select: { email: true } },
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PublicationSelect;

type PublicationRow = Prisma.PublicationGetPayload<{
  select: typeof publicationSelect;
}>;

function presentPublication(row: PublicationRow) {
  const { author, ...rest } = row;
  return {
    ...rest,
    authorEmail: author?.email ?? null,
  };
}

function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
  return slug || `publicacion-${Date.now().toString(36)}`;
}

@Injectable()
export class PublicationsService {
  constructor(private readonly prisma: DatabaseService) {}

  async findAll(orgId: string, query: ListPublicationsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.PublicationWhereInput = {
      organizationId: orgId,
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.publication.findMany({
        where,
        select: publicationSelect,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.publication.count({ where }),
    ]);

    return {
      items: items.map(presentPublication),
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async findOne(orgId: string, id: string) {
    const publication = await this.prisma.publication.findFirst({
      where: { id, organizationId: orgId },
      select: publicationSelect,
    });
    if (!publication) {
      throw new NotFoundException('Publicación no encontrada');
    }
    return presentPublication(publication);
  }

  async create(orgId: string, dto: CreatePublicationDto, actor: AuthUser) {
    const status = dto.status ?? 'DRAFT';
    const requestedSlug = dto.slug?.trim();
    let slug = this.normalizeSlug(requestedSlug || dto.title);

    const existing = await this.prisma.publication.findFirst({
      where: { organizationId: orgId, slug },
      select: { id: true },
    });
    if (existing) {
      if (requestedSlug) {
        throw new ConflictException(
          `El slug "${slug}" ya existe en esta organización`,
        );
      }
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    try {
      const created = await this.prisma.publication.create({
        data: {
          organizationId: orgId,
          title: dto.title.trim(),
          slug,
          summary: dto.summary ?? null,
          content: dto.content ?? null,
          coverImageUrl: dto.coverImageUrl ?? null,
          status,
          authorId: actor.id,
          publishedAt: status === 'PUBLISHED' ? new Date() : null,
        },
        select: publicationSelect,
      });
      return presentPublication(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `El slug "${slug}" ya existe en esta organización`,
        );
      }
      throw err;
    }
  }

  async update(orgId: string, id: string, dto: UpdatePublicationDto) {
    const current = await this.prisma.publication.findFirst({
      where: { id, organizationId: orgId },
      select: { id: true, status: true, publishedAt: true },
    });
    if (!current) {
      throw new NotFoundException('Publicación no encontrada');
    }

    const data: Prisma.PublicationUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.slug !== undefined) data.slug = this.normalizeSlug(dto.slug);
    if (dto.summary !== undefined) data.summary = dto.summary;
    if (dto.content !== undefined) data.content = dto.content;
    if (dto.coverImageUrl !== undefined) {
      data.coverImageUrl = dto.coverImageUrl;
    }
    if (dto.status !== undefined) {
      data.status = dto.status;
      if (dto.status === 'PUBLISHED' && !current.publishedAt) {
        data.publishedAt = new Date();
      }
    }

    try {
      const updated = await this.prisma.publication.update({
        where: { id: current.id },
        data,
        select: publicationSelect,
      });
      return presentPublication(updated);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `El slug "${data.slug as string}" ya existe en esta organización`,
        );
      }
      throw err;
    }
  }

  private normalizeSlug(value: string): string {
    return slugifyTitle(value);
  }
}
