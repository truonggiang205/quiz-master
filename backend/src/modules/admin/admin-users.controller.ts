import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import {
  Controller,
  Get,
  Patch,
  Post,
  Param,
  Body,
  Query,
  ForbiddenException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdminUsersService } from './admin-users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { CreateUsersDto } from './dto/create-users.dto.js';
import { ResetUserPasswordDto } from './dto/reset-user-password.dto.js';
import { createSuccessResponse } from '../../common/dto/api-response.dto.js';

@ApiTags('Admin Users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  private checkAdmin(user?: any) {
    if (!user || user.role !== 'ADMIN') {
      throw new ForbiddenException('Bạn không có quyền truy cập');
    }
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách người dùng (Admin)' })
  async getUsers(
    @CurrentUser() user: any,
    @Query('role') role?: string,
    @Query('search') search?: string,
  ) {
    this.checkAdmin(user);
    const users = await this.adminUsersService.getUsers(role, search);
    return createSuccessResponse(users);
  }

  @Post()
  @ApiOperation({ summary: 'Tạo tài khoản giáo viên hoặc học sinh, không cần mã xác nhận email (Admin)' })
  async createUser(@CurrentUser() user: any, @Body() dto: CreateUserDto) {
    this.checkAdmin(user);
    const created = await this.adminUsersService.createUser(dto);
    return createSuccessResponse(created, 'Tạo tài khoản thành công');
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Tạo nhiều tài khoản một lượt; mỗi dòng có kết quả riêng (Admin)' })
  async createUsers(@CurrentUser() user: any, @Body() dto: CreateUsersDto) {
    this.checkAdmin(user);
    return createSuccessResponse(await this.adminUsersService.createUsers(dto.users));
  }

  @Patch(':id/toggle-status')
  @ApiOperation({ summary: 'Khóa/mở khóa tài khoản (Admin)' })
  async toggleUserStatus(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    this.checkAdmin(user);
    const updated = await this.adminUsersService.toggleUserStatus(id);
    return createSuccessResponse(updated, 'Cập nhật trạng thái thành công');
  }

  @Patch(':id/reset-password')
  @ApiOperation({ summary: 'Đặt lại mật khẩu cho tài khoản (Admin)' })
  async resetUserPassword(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ResetUserPasswordDto,
  ) {
    this.checkAdmin(user);
    const result = await this.adminUsersService.resetUserPassword(id, dto.newPassword);
    return createSuccessResponse(result, 'Đặt lại mật khẩu thành công');
  }
}
