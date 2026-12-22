import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { DatabaseService } from '../../database/database.service';
import type { AuthUser } from '../../auth/decorators/current-user.decorator';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { canAssignRole, canManageUser } from '../../common/auth/roles';

@Injectable()
export class UsersService {
  constructor(private prisma: DatabaseService) {}

  async findAll(orgId: string) {
    return this.prisma.user.findMany({
      where: { organizationId: orgId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async findOne(orgId: string, id: string) {
    return this.prisma.user.findFirst({
      where: { id, organizationId: orgId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async create(orgId: string, dto: CreateUserDto, actor: AuthUser) {
    const role = dto.role ?? 'VIEWER';
    if (!canAssignRole(actor?.role, role)) {
      throw new ForbiddenException('No puedes asignar ese rol');
    }

    const email = dto.email.trim();
    const existing = await this.prisma.user.findFirst({
      where: { organizationId: orgId, email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `El email "${email}" ya está registrado en esta organización`,
      );
    }

    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, 12)
      : null;

    try {
      return await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          role,
          isActive: dto.isActive ?? true,
          organizationId: orgId,
        },
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `El email "${email}" ya está registrado en esta organización`,
        );
      }
      throw err;
    }
  }

  async update(orgId: string, id: string, dto: UpdateUserDto, actor: AuthUser) {
    const target = await this.prisma.user.findFirst({
      where: { id, organizationId: orgId },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (!canManageUser(actor?.role, target.role)) {
      throw new ForbiddenException(
        'No puedes gestionar un usuario de igual o mayor privilegio',
      );
    }

    if (dto.role !== undefined && !canAssignRole(actor?.role, dto.role)) {
      throw new ForbiddenException('No puedes asignar ese rol');
    }

    const data: { role?: string; isActive?: boolean } = {};
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    return this.prisma.user.update({
      where: { id: target.id },
      data,
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async resetPassword(
    orgId: string,
    id: string,
    dto: ResetPasswordDto,
    actor: AuthUser,
  ) {
    const target = await this.prisma.user.findFirst({
      where: { id, organizationId: orgId },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new NotFoundException('Usuario no encontrado');
    }
    if (!canManageUser(actor?.role, target.role)) {
      throw new ForbiddenException(
        'No puedes gestionar un usuario de igual o mayor privilegio',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: target.id },
        data: { passwordHash },
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return updated;
  }
}
