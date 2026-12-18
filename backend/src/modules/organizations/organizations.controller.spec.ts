import { ForbiddenException } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

describe('OrganizationsController', () => {
  let controller: OrganizationsController;
  let service: jest.Mocked<OrganizationsService>;

  beforeEach(() => {
    service = {
      findOne: jest.fn(),
      findAll: jest.fn(),
      create: jest.fn(),
      getSummary: jest.fn(),
      findBySlug: jest.fn(),
      getPublicStats: jest.fn(),
    } as unknown as jest.Mocked<OrganizationsService>;
    controller = new OrganizationsController(service);
  });

  it('rechaza acceso cross-tenant en findOne para ADMIN de otra org', () => {
    expect(() =>
      controller.findOne('org-2', 'org-1', {
        id: 'u1',
        email: 'admin@org1.cl',
        orgId: 'org-1',
        role: 'ADMIN',
      }),
    ).toThrow(ForbiddenException);
    expect(service.findOne).not.toHaveBeenCalled();
  });

  it('permite acceso en findOne a la propia organización', () => {
    service.findOne.mockResolvedValue({ id: 'org-1' } as any);
    controller.findOne('org-1', 'org-1', {
      id: 'u1',
      email: 'admin@org1.cl',
      orgId: 'org-1',
      role: 'ADMIN',
    });
    expect(service.findOne).toHaveBeenCalledWith('org-1');
  });

  it('permite a SUPERADMIN consultar otra organización en findOne', () => {
    service.findOne.mockResolvedValue({ id: 'org-2' } as any);
    controller.findOne('org-2', 'org-1', {
      id: 'u1',
      email: 'root@impacta.cl',
      orgId: 'org-1',
      role: 'SUPERADMIN',
    });
    expect(service.findOne).toHaveBeenCalledWith('org-2');
  });
});
