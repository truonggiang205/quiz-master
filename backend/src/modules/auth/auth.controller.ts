import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ApiTags, ApiOperation, ApiResponse as SwaggerResponse } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AuthThrottlerGuard, OTP_EMAIL_LIMIT, SESSION_LIMIT } from './auth-throttle.js';
import { AuthService } from './auth.service.js';
import { LoginDto, RegisterDto, VerifyOtpDto, ForgotPasswordDto, ResetPasswordDto, ChangePasswordDto } from './dto/login.dto.js';
import { AdminSettingsService } from '../admin/admin-settings.service.js';
import { AllowDuringMaintenance, MAINTENANCE_MESSAGE } from '../system/maintenance.guard.js';
import { createSuccessResponse } from '../../common/dto/api-response.dto.js';

@ApiTags('Auth')
@Controller('auth')
@UseGuards(AuthThrottlerGuard)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly settingsService: AdminSettingsService,
  ) {}

  @Post('login')
  @AllowDuringMaintenance()
  @ApiOperation({ summary: 'Đăng nhập vào hệ thống (Teacher / Student)' })
  @SwaggerResponse({ status: 200, description: 'Đăng nhập thành công, trả về token và thông tin người dùng' })
  async login(@Body() loginDto: LoginDto) {
    const result = await this.authService.login(loginDto);
    // Admin vẫn phải đăng nhập được để tắt chế độ bảo trì
    if (result.user.role !== 'ADMIN' && (await this.settingsService.getSettings()).maintenanceMode) {
      throw new ServiceUnavailableException(MAINTENANCE_MESSAGE);
    }
    return createSuccessResponse(result, 'Đăng nhập thành công');
  }

  @Post('register')
  @Throttle(OTP_EMAIL_LIMIT)
  @ApiOperation({ summary: 'Đăng ký tài khoản mới và gửi OTP' })
  @SwaggerResponse({ status: 201, description: 'Đăng ký thành công, yêu cầu xác thực OTP' })
  async register(@Body() registerDto: RegisterDto) {
    if (!(await this.settingsService.getSettings()).allowRegistration) {
      throw new ForbiddenException('Hệ thống đang tạm ngừng nhận đăng ký tài khoản mới');
    }
    const result = await this.authService.register(registerDto);
    return createSuccessResponse(result, 'Mã OTP đã được gửi đến email của bạn');
  }

  @Post('verify-otp')
  @ApiOperation({ summary: 'Xác thực mã OTP' })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    const result = await this.authService.verifyOtp(dto);
    return createSuccessResponse(result, 'Xác thực thành công');
  }

  @Post('forgot-password')
  @Throttle(OTP_EMAIL_LIMIT)
  @ApiOperation({ summary: 'Yêu cầu gửi OTP khôi phục mật khẩu' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    const result = await this.authService.forgotPassword(dto);
    return createSuccessResponse(result, 'Nếu email này đã đăng ký, mã OTP sẽ được gửi đến hộp thư của bạn');
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Đặt lại mật khẩu bằng OTP' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    const result = await this.authService.resetPassword(dto);
    return createSuccessResponse(result, 'Đặt lại mật khẩu thành công');
  }

  @Post('change-password')
  @Throttle(SESSION_LIMIT)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Đổi mật khẩu của chính mình, trả về token mới' })
  async changePassword(@CurrentUser() user: any, @Body() dto: ChangePasswordDto) {
    const result = await this.authService.changePassword(user.id, dto);
    return createSuccessResponse(result, 'Đổi mật khẩu thành công');
  }

  @Get('me')
  @SkipThrottle({ ip: true, account: true })
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Lấy thông tin người dùng hiện tại' })
  async getMe(@CurrentUser() user: any) {
    const fullUser = await this.authService.getCurrentUser(user.id);
    return createSuccessResponse(fullUser);
  }
}
