import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUser } from '../../auth/decorators/current-user.decorator';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

@Controller('users')
@UseGuards(RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles('SUPERADMIN', 'ADMIN')
  findAll(@CurrentTenant() orgId: string) {
    return this.usersService.findAll(orgId);
  }

  @Get(':id')
  @Roles('SUPERADMIN', 'ADMIN')
  findOne(@CurrentTenant() orgId: string, @Param('id') id: string) {
    return this.usersService.findOne(orgId, id);
  }

  @Post()
  @Roles('SUPERADMIN', 'ADMIN')
  create(
    @CurrentTenant() orgId: string,
    @Body() createUserDto: CreateUserDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.create(orgId, createUserDto, actor);
  }

  @Patch(':id')
  @Roles('SUPERADMIN', 'ADMIN')
  update(
    @CurrentTenant() orgId: string,
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.update(orgId, id, updateUserDto, actor);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  @Roles('SUPERADMIN', 'ADMIN')
  resetPassword(
    @CurrentTenant() orgId: string,
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.resetPassword(orgId, id, dto, actor);
  }
}
