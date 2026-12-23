import { NotFoundException } from '@nestjs/common';
import { SpeciesService } from './species.service';
import { DatabaseService } from '../../database/database.service';
import { StorageService } from '../storage/storage.service';

describe('SpeciesService (subida de imagen)', () => {
  const dto = { commonName: 'Alerce', scientificName: 'Fitzroya cupressoides' };

  function setup() {
    const prisma = {
      species: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };
    const storage = {
      uploadFile: jest.fn(),
    };
    const service = new SpeciesService(
      prisma as unknown as DatabaseService,
      storage as unknown as StorageService,
    );
    return { service, prisma, storage };
  }

  it('crea especie con imagen y usa prefijo del tenant del JWT', async () => {
    const { service, prisma, storage } = setup();
    const file = { buffer: Buffer.from('x') } as Express.Multer.File;
    storage.uploadFile.mockResolvedValue(
      '/api/assets/organizations/org-a/species/uuid.png',
    );
    prisma.species.create.mockResolvedValue({
      id: 'sp-1',
      organizationId: 'org-a',
      imageUrl: '/api/assets/organizations/org-a/species/uuid.png',
    });

    await service.create('org-a', dto, file);

    expect(storage.uploadFile).toHaveBeenCalledWith(
      file,
      'organizations/org-a/species',
    );
    expect(prisma.species.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-a',
          imageUrl: '/api/assets/organizations/org-a/species/uuid.png',
        }),
      }),
    );
  });

  it('crea especie sin imagen con imageUrl null', async () => {
    const { service, prisma, storage } = setup();
    prisma.species.create.mockResolvedValue({ id: 'sp-1', imageUrl: null });

    await service.create('org-a', dto);

    expect(storage.uploadFile).not.toHaveBeenCalled();
    expect(prisma.species.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ imageUrl: null }),
      }),
    );
  });

  it('no sube imagen si la especie pertenece a otro tenant (404)', async () => {
    const { service, prisma, storage } = setup();
    prisma.species.findFirst.mockResolvedValue(null);
    const file = { buffer: Buffer.from('x') } as Express.Multer.File;

    await expect(
      service.update('org-b', 'species-de-org-a', {}, file),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(storage.uploadFile).not.toHaveBeenCalled();
    expect(prisma.species.update).not.toHaveBeenCalled();
  });

  it('actualiza imagen reemplazando imageUrl existente', async () => {
    const { service, prisma, storage } = setup();
    prisma.species.findFirst.mockResolvedValue({
      id: 'sp-1',
      organizationId: 'org-a',
      imageUrl: '/api/assets/viejo.png',
    });
    storage.uploadFile.mockResolvedValue(
      '/api/assets/organizations/org-a/species/nuevo.png',
    );
    prisma.species.update.mockResolvedValue({
      id: 'sp-1',
      imageUrl: '/api/assets/organizations/org-a/species/nuevo.png',
    });
    const file = { buffer: Buffer.from('x') } as Express.Multer.File;

    await service.update('org-a', 'sp-1', { commonName: 'Alerce' }, file);

    expect(prisma.species.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'sp-1', organizationId: 'org-a' },
        data: expect.objectContaining({
          commonName: 'Alerce',
          imageUrl: '/api/assets/organizations/org-a/species/nuevo.png',
        }),
      }),
    );
  });
});
