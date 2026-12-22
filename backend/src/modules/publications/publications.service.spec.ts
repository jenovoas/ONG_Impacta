import { ConflictException, NotFoundException } from '@nestjs/common';
import { PublicationsService } from './publications.service';
import { AuthUser } from '../../auth/decorators/current-user.decorator';

describe('PublicationsService', () => {
  const orgId = 'org-1';
  const actor: AuthUser = {
    id: 'user-1',
    email: 'admin@org.cl',
    orgId,
    role: 'ADMIN',
  };
  let prisma: any;
  let service: PublicationsService;

  beforeEach(() => {
    prisma = {
      publication: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new PublicationsService(prisma);
  });

  it('crea una publicación DRAFT con slug derivado y authorEmail', async () => {
    prisma.publication.findFirst.mockResolvedValue(null);
    prisma.publication.create.mockResolvedValue({
      id: 'pub-1',
      organizationId: orgId,
      title: 'Hola Mundo',
      slug: 'hola-mundo',
      summary: null,
      content: null,
      coverImageUrl: null,
      status: 'DRAFT',
      authorId: actor.id,
      author: { email: actor.email },
      publishedAt: null,
      createdAt: new Date('2026-12-22T00:00:00Z'),
      updatedAt: new Date('2026-12-22T00:00:00Z'),
    });

    const result = await service.create(orgId, { title: 'Hola Mundo' }, actor);

    expect(prisma.publication.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: orgId,
        title: 'Hola Mundo',
        slug: 'hola-mundo',
        status: 'DRAFT',
        authorId: actor.id,
        publishedAt: null,
      }),
      select: expect.any(Object),
    });
    expect(result.authorEmail).toBe('admin@org.cl');
    expect(result.slug).toBe('hola-mundo');
  });

  it('asigna publishedAt al crear o pasar a PUBLISHED', async () => {
    prisma.publication.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'pub-1',
        status: 'DRAFT',
        publishedAt: null,
      });
    prisma.publication.create.mockResolvedValue({
      id: 'pub-1',
      organizationId: orgId,
      title: 'Publicada',
      slug: 'publicada',
      summary: null,
      content: null,
      coverImageUrl: null,
      status: 'PUBLISHED',
      authorId: actor.id,
      author: { email: actor.email },
      publishedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    prisma.publication.update.mockResolvedValue({
      id: 'pub-1',
      organizationId: orgId,
      title: 'Publicada',
      slug: 'publicada',
      summary: null,
      content: null,
      coverImageUrl: null,
      status: 'PUBLISHED',
      authorId: actor.id,
      author: { email: actor.email },
      publishedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const created = await service.create(
      orgId,
      { title: 'Publicada', status: 'PUBLISHED' },
      actor,
    );
    expect(created.status).toBe('PUBLISHED');

    await service.update(orgId, 'pub-1', { status: 'PUBLISHED' });
    expect(prisma.publication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pub-1' },
        data: expect.objectContaining({
          status: 'PUBLISHED',
          publishedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('lista con paginación y filtro de estado acotado a la organización', async () => {
    prisma.publication.findMany.mockResolvedValue([]);
    prisma.publication.count.mockResolvedValue(3);

    const result = await service.findAll(orgId, {
      status: 'DRAFT',
      page: 2,
      pageSize: 1,
    });

    expect(prisma.publication.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: orgId, status: 'DRAFT' },
        skip: 1,
        take: 1,
      }),
    );
    expect(result.meta).toEqual({
      total: 3,
      page: 2,
      pageSize: 1,
      totalPages: 3,
    });
  });

  it('responde 404 para publicación de otra organización', async () => {
    prisma.publication.findFirst.mockResolvedValue(null);
    await expect(service.findOne(orgId, 'pub-ajena')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('responde 409 si el slug explícito ya existe', async () => {
    prisma.publication.findFirst.mockResolvedValue({ id: 'pub-existente' });
    await expect(
      service.create(orgId, { title: 'Otra', slug: 'existente' }, actor),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
