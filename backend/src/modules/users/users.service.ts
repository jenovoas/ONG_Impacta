import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { AuthUser } from '../../auth/decorators/current-user.decorator';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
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

    const existing = await this.prisma.user.findFirst({
      where: { organizationId: orgId, email: dto.email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `El email "${dto.email}" ya está registrado en esta organización`,
      );
    }

    return this.prisma.user.create({
      data: {
        email: dto.email,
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
}
