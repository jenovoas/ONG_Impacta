import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../auth/decorators/current-user.decorator';

describe('UsersService', () => {
  let service: UsersService;
  const actor: AuthUser = {
    id: 'admin-1',
    email: 'admin@org.cl',
    orgId: 'org-1',
    role: 'ADMIN',
  };

  const mockDatabase = {
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    refreshToken: {
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDatabase.$transaction.mockImplementation((operations) =>
      Promise.all(operations),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: DatabaseService, useValue: mockDatabase },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('crea usuario con password bcrypt y rechaza duplicado con 409', async () => {
    mockDatabase.user.findFirst.mockResolvedValueOnce(null);
    let savedData: any;
    mockDatabase.user.create.mockImplementation(({ data }) => {
      savedData = data;
      return Promise.resolve({ id: 'u-1', ...data });
    });

    await service.create(
      'org-1',
      { email: 'nuevo@org.cl', password: 'secreto123', role: 'OPERATOR' },
      actor,
    );

    expect(savedData.passwordHash).toBeDefined();
    expect(savedData.passwordHash).not.toBe('secreto123');
    expect(await bcrypt.compare('secreto123', savedData.passwordHash)).toBe(
      true,
    );

    mockDatabase.user.findFirst.mockResolvedValueOnce({ id: 'u-1' });
    await expect(
      service.create('org-1', { email: 'nuevo@org.cl' }, actor),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('resetPassword exige rango inferior y revoca refresh tokens', async () => {
    mockDatabase.user.findFirst.mockResolvedValue({
      id: 'u-2',
      role: 'OPERATOR',
    });
    mockDatabase.user.update.mockResolvedValue({
      id: 'u-2',
      email: 'operador@org.cl',
      role: 'OPERATOR',
      isActive: true,
      createdAt: new Date(),
    });
    mockDatabase.refreshToken.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.resetPassword(
      'org-1',
      'u-2',
      { password: 'nuevaClave123' },
      actor,
    );

    expect(result.id).toBe('u-2');
    expect(mockDatabase.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u-2' },
        data: { passwordHash: expect.any(String) },
      }),
    );
    expect(mockDatabase.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u-2', revokedAt: null },
      }),
    );

    mockDatabase.user.findFirst.mockResolvedValue({
      id: 'admin-target',
      role: 'ADMIN',
    });
    await expect(
      service.resetPassword(
        'org-1',
        'admin-target',
        { password: 'nuevaClave123' },
        actor,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
