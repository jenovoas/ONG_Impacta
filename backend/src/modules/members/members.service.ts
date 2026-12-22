import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { validateRut } from '../../common/utils/rut.validator';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';

@Injectable()
export class MembersService {
  constructor(private prisma: DatabaseService) {}

  async findAll(
    orgId: string,
    filters: { status?: string; page?: number; pageSize?: number },
  ) {
    const { status, page = 1, pageSize = 20 } = filters;
    const skip = (page - 1) * pageSize;

    const [items, total] = await Promise.all([
      this.prisma.member.findMany({
        where: { organizationId: orgId, status },
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.member.count({
        where: { organizationId: orgId, status },
      }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getDonorsSummary(orgId: string) {
    const donations = await this.prisma.donation.findMany({
      where: { organizationId: orgId },
      select: {
        memberId: true,
        amount: true,
        status: true,
        recurringStatus: true,
        subscriptionId: true,
        sourceType: true,
        createdAt: true,
        member: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    const groups = new Map<
      string,
      {
        memberId: string | null;
        name: string;
        email: string | null;
        registeredCount: number;
        succeededCount: number;
        totalSucceeded: number;
        recurringCount: number;
        lastDonationAt: Date | null;
      }
    >();

    for (const donation of donations) {
      const memberId = donation.memberId ?? null;
      const key = memberId ?? 'anonymous';
      let entry = groups.get(key);
      if (!entry) {
        const name = donation.member
          ? `${donation.member.firstName} ${donation.member.lastName}`.trim()
          : 'Donantes anónimos';
        entry = {
          memberId,
          name: name || 'Donante sin nombre',
          email: donation.member?.email ?? null,
          registeredCount: 0,
          succeededCount: 0,
          totalSucceeded: 0,
          recurringCount: 0,
          lastDonationAt: null,
        };
        groups.set(key, entry);
      }

      entry.registeredCount += 1;
      if (donation.status === 'SUCCEEDED') {
        entry.succeededCount += 1;
        entry.totalSucceeded += Number(donation.amount);
      }
      if (
        donation.recurringStatus ||
        donation.subscriptionId ||
        donation.sourceType === 'SUBSCRIPTION'
      ) {
        entry.recurringCount += 1;
      }
      if (
        !entry.lastDonationAt ||
        donation.createdAt.getTime() > entry.lastDonationAt.getTime()
      ) {
        entry.lastDonationAt = donation.createdAt;
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (b.totalSucceeded !== a.totalSucceeded) {
        return b.totalSucceeded - a.totalSucceeded;
      }
      return a.name.localeCompare(b.name, 'es');
    });
  }

  async findOne(orgId: string, id: string) {
    const member = await this.prisma.member.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!member) {
      throw new NotFoundException('Member not found');
    }
    return member;
  }

  async create(orgId: string, data: CreateMemberDto) {
    if (data.rut && !validateRut(data.rut)) {
      throw new BadRequestException('Invalid RUT');
    }

    const { firstName, lastName, email, phone, rut, status } = data;

    return this.prisma.member.create({
      data: {
        firstName,
        lastName,
        email,
        phone: phone || null,
        rut: rut || null,
        status: status || 'ACTIVE',
        organizationId: orgId,
      },
    });
  }

  async update(orgId: string, id: string, data: UpdateMemberDto) {
    if (data.rut && !validateRut(data.rut)) {
      throw new BadRequestException('Invalid RUT');
    }

    const { firstName, lastName, email, phone, rut, status } = data;
    const updatePayload: {
      firstName?: string;
      lastName?: string;
      email?: string;
      phone?: string | null;
      rut?: string | null;
      status?: string;
    } = {};
    if (firstName !== undefined) updatePayload.firstName = firstName;
    if (lastName !== undefined) updatePayload.lastName = lastName;
    if (email !== undefined) updatePayload.email = email;
    if (phone !== undefined) updatePayload.phone = phone || null;
    if (rut !== undefined) updatePayload.rut = rut || null;
    if (status !== undefined) updatePayload.status = status;

    return this.prisma.member.updateMany({
      where: { id, organizationId: orgId },
      data: updatePayload,
    });
  }
}
