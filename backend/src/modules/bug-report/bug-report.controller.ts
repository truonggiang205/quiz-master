import { Controller, Post, Get, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BugReportService } from './bug-report.service.js';
import { CreateBugReportDto, UpdateBugReportStatusDto } from './bug-report.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { createSuccessResponse } from '../../common/dto/api-response.dto.js';

@ApiTags('Bug Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reports')
export class BugReportController {
  constructor(private readonly bugReportService: BugReportService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo báo cáo lỗi (Student/Teacher)' })
  async createReport(@CurrentUser() user: any, @Body() dto: CreateBugReportDto) {
    const data = await this.bugReportService.create(user.id, dto);
    return createSuccessResponse(data, 'Đã gửi báo cáo thành công');
  }

  @Get()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Lấy tất cả báo cáo lỗi (Admin)' })
  async getAllReports() {
    const data = await this.bugReportService.getAllReports();
    return createSuccessResponse(data);
  }

  @Patch(':id/status')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Cập nhật trạng thái báo cáo (Admin)' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateBugReportStatusDto,
  ) {
    const data = await this.bugReportService.updateStatus(id, dto);
    return createSuccessResponse(data, 'Cập nhật trạng thái thành công');
  }

  @Delete(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Xóa báo cáo lỗi (Admin)' })
  async deleteReport(@Param('id') id: string) {
    const data = await this.bugReportService.deleteReport(id);
    return createSuccessResponse(data, 'Xóa báo cáo thành công');
  }
}
