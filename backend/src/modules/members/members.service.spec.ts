import { Test, TestingModule } from '@nestjs/testing';
import { MembersService } from './members.service';
import { DatabaseService } from '../../database/database.service';

describe('MembersService', () => {
  let service: MembersService;

  const mockDatabase = {
    member: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    donation: {
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MembersService,
        { provide: DatabaseService, useValue: mockDatabase },
      ],
    }).compile();

    service = module.get<MembersService>(MembersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('agrupa donantes por miembro con conteos, total y recurrencia', async () => {
    mockDatabase.donation.findMany.mockResolvedValue([
      {
        memberId: 'm1',
        amount: 10000,
        status: 'SUCCEEDED',
        recurringStatus: 'ACTIVE',
        subscriptionId: null,
        sourceType: 'DIRECT',
        createdAt: new Date('2026-12-01T00:00:00Z'),
        member: {
          id: 'm1',
          firstName: 'Ana',
          lastName: 'Paz',
          email: 'ana@org.cl',
        },
      },
      {
        memberId: 'm1',
        amount: 5000,
        status: 'PENDING',
        recurringStatus: null,
        subscriptionId: null,
        sourceType: 'DIRECT',
        createdAt: new Date('2026-12-10T00:00:00Z'),
        member: {
          id: 'm1',
          firstName: 'Ana',
          lastName: 'Paz',
          email: 'ana@org.cl',
        },
      },
      {
        memberId: null,
        amount: 2000,
        status: 'SUCCEEDED',
        recurringStatus: null,
        subscriptionId: null,
        sourceType: 'DIRECT',
        createdAt: new Date('2026-12-02T00:00:00Z'),
        member: null,
      },
    ]);

    const result = await service.getDonorsSummary('org-1');

    expect(mockDatabase.donation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-1' } }),
    );
    const ana = result.find((row) => row.memberId === 'm1');
    expect(ana).toMatchObject({
      name: 'Ana Paz',
      registeredCount: 2,
      succeededCount: 1,
      totalSucceeded: 10000,
      recurringCount: 1,
    });
    expect(ana?.lastDonationAt).toEqual(new Date('2026-12-10T00:00:00Z'));
    const anonymous = result.find((row) => row.memberId === null);
    expect(anonymous).toMatchObject({
      name: 'Donantes anónimos',
      totalSucceeded: 2000,
    });
  });
});
