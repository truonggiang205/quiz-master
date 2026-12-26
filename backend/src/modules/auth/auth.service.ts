import {
  Injectable,
  UnauthorizedException,
  OnModuleInit,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from '../../entities/user.entity.js';
import {
  LoginDto,
  RegisterDto,
  VerifyOtpDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
} from './dto/login.dto.js';
import { MailerService } from '../mailer/mailer.service.js';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import crypto from 'crypto';
import { sessionInvalid } from '../../common/errors.js';
import { AccountAccessService } from './account-access.service.js';

// Precomputed bcrypt hash of a random password used to mitigate timing attacks on invalid emails
const DUMMY_BCRYPT_HASH =
  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$/;

/** Wrong codes allowed for one OTP before that OTP is destroyed. */
const MAX_FAILURES_PER_OTP = 5;
/** Wrong codes allowed per account per window, however many OTPs were requested. */
const MAX_FAILURES_PER_WINDOW = 15;
const FAILURE_WINDOW_MS = 60 * 60_000;

interface OtpFailures {
  currentOtp: number;
  total: number;
  resetAt: number;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private static readonly otpFailures = new Map<string, OtpFailures>();

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly mailerService: MailerService,
    private readonly jwtService: JwtService,
  ) {}

  async onModuleInit() {
    // No mock seeding
  }

  /**
   * Generates a cryptographically secure 6-digit OTP code using CSPRNG
   */
  private generateOtp(): string {
    return crypto.randomInt(100000, 1000000).toString();
  }

  /**
   * Constant-time string comparison to prevent side-channel timing attacks
   */
  private isTimingSafeEqual(a?: string | null, b?: string | null): boolean {
    if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  /** Loads an account together with the secrets that are hidden from normal queries. */
  private findWithSecrets(email: string): Promise<UserEntity | null> {
    return this.userRepo.findOne({
      where: { email },
      select: {
        id: true, name: true, email: true, role: true, avatar: true, phone: true, school: true,
        dob: true, gender: true, isVerified: true, isActive: true,
        password: true, otpCode: true, otpExpiresAt: true,
      },
    });
  }

  private getOtpFailures(email: string): OtpFailures {
    const existing = AuthService.otpFailures.get(email);
    if (existing && existing.resetAt > Date.now()) return existing;
    AuthService.otpFailures.delete(email);
    return { currentOtp: 0, total: 0, resetAt: Date.now() + FAILURE_WINDOW_MS };
  }

  /** Checked before the OTP itself, so a locked account gives no hint about the code. */
  private assertOtpAttemptsLeft(email: string): void {
    if (this.getOtpFailures(email).total >= MAX_FAILURES_PER_WINDOW) {
      throw new HttpException(
        { message: 'Bạn đã nhập sai mã OTP quá nhiều lần. Vui lòng thử lại sau 1 giờ.', error: 'TOO_MANY_REQUESTS' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Wipes the OTP after 5 wrong codes and keeps an hourly total that a new OTP does not reset. */
  private async handleFailedOtpAttempt(email: string, user: UserEntity): Promise<never> {
    const failures = this.getOtpFailures(email);
    failures.currentOtp += 1;
    failures.total += 1;
    AuthService.otpFailures.set(email, failures);

    if (failures.currentOtp >= MAX_FAILURES_PER_OTP) {
      failures.currentOtp = 0;
      user.otpCode = null;
      user.otpExpiresAt = null;
      await this.userRepo.save(user);
      throw new BadRequestException(
        'Mã OTP đã bị vô hiệu hóa do nhập sai quá 5 lần. Vui lòng yêu cầu mã OTP mới.',
      );
    }
    throw new BadRequestException('Mã OTP không chính xác');
  }

  /** A new OTP restarts its own counter but never the hourly total. */
  private startNewOtp(email: string): void {
    const failures = AuthService.otpFailures.get(email);
    if (failures) failures.currentOtp = 0;
  }

  private clearOtpAttempts(email: string): void {
    AuthService.otpFailures.delete(email);
  }

  /**
   * Returning an OTP in the response hands the account to whoever asked for it,
   * so it needs an explicit opt-in and is impossible in production.
   */
  private canExposeDevOtp(): boolean {
    return process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_OTP === 'true';
  }

  /**
   * Checked before any account lookup, so the refusal is the same for every
   * email and never reveals which ones are registered.
   */
  private assertCanDeliverOtp(advice: string): void {
    if (!this.mailerService.isConfigured() && !this.canExposeDevOtp()) {
      throw new ServiceUnavailableException(`Hệ thống chưa gửi được email. ${advice}`);
    }
  }

  async login(loginDto: LoginDto) {
    const cleanEmail = (loginDto.email || '').trim().toLowerCase();
    const user = await this.findWithSecrets(cleanEmail);

    if (!user) {
      // Execute dummy bcrypt comparison to ensure uniform response timing (~100ms)
      await bcrypt.compare(loginDto.password || '', DUMMY_BCRYPT_HASH);
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    if (!loginDto.password) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    if (BCRYPT_HASH.test(user.password)) {
      if (!(await bcrypt.compare(loginDto.password, user.password))) {
        throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
      }
    } else {
      // Legacy plaintext row. Comparing plaintext against a bcrypt hash would let
      // anyone holding a leaked hash log in with the hash itself.
      if (!this.isTimingSafeEqual(loginDto.password, user.password)) {
        throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
      }
      user.password = await bcrypt.hash(loginDto.password, 10);
      await this.userRepo.save(user);
    }

    // Account state is revealed only to someone who knows the password.
    if (user.isActive === false) {
      throw new UnauthorizedException(
        'Tài khoản của bạn đã bị khóa bởi quản trị viên. Vui lòng liên hệ hỗ trợ.',
      );
    }

    if (!user.isVerified) {
      throw new UnauthorizedException(
        'Tài khoản chưa được xác thực. Vui lòng xác thực email.',
      );
    }

    const token = this.jwtService.sign(AccountAccessService.createPayload(user));

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
        phone: user.phone,
        school: user.school,
      },
      token,
      expiresIn: 86400,
    };
  }

  async register(dto: RegisterDto) {
    this.assertCanDeliverOtp('Vui lòng nhờ quản trị viên tạo tài khoản cho bạn.');
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    const existing = await this.findWithSecrets(cleanEmail);
    if (existing && existing.isVerified) {
      throw new ConflictException('Email này đã được đăng ký tài khoản');
    }

    // Role whitelist: prohibit privilege escalation via registration
    const allowedRoles: ('TEACHER' | 'STUDENT')[] = ['STUDENT', 'TEACHER'];
    const safeRole = (dto.role && allowedRoles.includes(dto.role as any)) ? dto.role : 'STUDENT';

    // Generate cryptographically secure OTP
    const otpCode = this.generateOtp();
    const otpExpiresAt = new Date(Date.now() + 5 * 60000); // 5 minutes from now
    this.startNewOtp(cleanEmail);

    let user = existing;
    if (user) {
      // Re-register attempt for unverified user
      user.name = dto.name;
      user.password = await bcrypt.hash(dto.password, 10);
      user.role = safeRole;
      user.school = dto.school || 'Trường THPT';
      user.dob = dto.dob ? new Date(dto.dob) : null;
      user.gender = dto.gender || null;
      user.otpCode = otpCode;
      user.otpExpiresAt = otpExpiresAt;
    } else {
      user = this.userRepo.create({
        id: `user-${crypto.randomUUID()}`,
        name: dto.name,
        email: cleanEmail,
        password: await bcrypt.hash(dto.password, 10),
        role: safeRole,
        avatar: null,
        school: dto.school || 'Trường THPT',
        dob: dto.dob ? new Date(dto.dob) : null,
        gender: dto.gender || null,
        isVerified: false,
        isActive: true,
        otpCode,
        otpExpiresAt,
      });
    }

    await this.userRepo.save(user);

    // Send email
    const emailSent = await this.mailerService.sendOtpEmail(user.email, otpCode, 'REGISTER');

    if (!emailSent) {
      if (this.canExposeDevOtp()) {
        return { requireOtp: true, email: user.email, devOtp: otpCode };
      }
      throw new ServiceUnavailableException('Dịch vụ email chưa sẵn sàng. Vui lòng thử lại sau.');
    }

    return {
      requireOtp: true,
      email: user.email,
    };
  }

  private async assertOtpMatches(email: string, user: UserEntity, otp: string): Promise<void> {
    this.assertOtpAttemptsLeft(email);
    if (!user.otpCode || !user.otpExpiresAt) throw new BadRequestException('Mã OTP không chính xác');
    if (user.otpExpiresAt < new Date()) throw new BadRequestException('Mã OTP đã hết hạn');
    if (!this.isTimingSafeEqual(user.otpCode, (otp || '').trim())) {
      await this.handleFailedOtpAttempt(email, user);
    }
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    const user = await this.findWithSecrets(cleanEmail);
    if (!user) throw new BadRequestException('Mã OTP không chính xác');

    if (user.isActive === false) {
      throw new ForbiddenException('Tài khoản đã bị khóa bởi quản trị viên');
    }

    if (user.isVerified) throw new BadRequestException('Tài khoản đã được xác thực trước đó');

    await this.assertOtpMatches(cleanEmail, user, dto.otp);

    // Verify success: clear OTP and failed attempts
    this.clearOtpAttempts(cleanEmail);
    user.isVerified = true;
    user.otpCode = null;
    user.otpExpiresAt = null;
    await this.userRepo.save(user);

    const token = this.jwtService.sign(AccountAccessService.createPayload(user));

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
      },
      token,
      expiresIn: 86400,
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    this.assertCanDeliverOtp('Vui lòng nhờ quản trị viên đặt lại mật khẩu cho bạn.');
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    const user = await this.findWithSecrets(cleanEmail);
    // Same answer whether or not the account exists, so this endpoint cannot be
    // used to find out which emails are registered.
    if (!user || user.isActive === false) return { requireOtp: true, email: cleanEmail };

    const otpCode = this.generateOtp();
    user.otpCode = otpCode;
    user.otpExpiresAt = new Date(Date.now() + 5 * 60000); // 5 mins
    this.startNewOtp(cleanEmail);
    await this.userRepo.save(user);

    const emailSent = await this.mailerService.sendOtpEmail(
      user.email,
      otpCode,
      'FORGOT_PASSWORD',
    );

    if (!emailSent) {
      if (this.canExposeDevOtp()) {
        return { requireOtp: true, email: user.email, devOtp: otpCode };
      }
      throw new ServiceUnavailableException('Dịch vụ email chưa sẵn sàng. Vui lòng thử lại sau.');
    }

    return { requireOtp: true, email: user.email };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    const user = await this.findWithSecrets(cleanEmail);
    if (!user || user.isActive === false) throw new BadRequestException('Mã OTP không chính xác');

    await this.assertOtpMatches(cleanEmail, user, dto.otp);

    // Success: clear OTP, reset password, clear attempts
    this.clearOtpAttempts(cleanEmail);
    user.password = await bcrypt.hash(dto.newPassword, 10);
    user.otpCode = null;
    user.otpExpiresAt = null;
    if (!user.isVerified) user.isVerified = true;
    await this.userRepo.save(user);

    return { success: true };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: { id: true, email: true, role: true, name: true, password: true },
    });
    if (!user) throw sessionInvalid('Không tìm thấy thông tin người dùng');
    if (!(await bcrypt.compare(dto.currentPassword, user.password))) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác');
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại');
    }

    const password = await bcrypt.hash(dto.newPassword, 10);
    await this.userRepo.update(userId, { password, otpCode: null, otpExpiresAt: null });

    // The change ends every existing session, so this one continues on a new token.
    return { token: this.jwtService.sign(AccountAccessService.createPayload({ ...user, password })) };
  }

  async getCurrentUser(userId: string): Promise<UserEntity> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        phone: true,
        school: true,
        isVerified: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw sessionInvalid('Không tìm thấy thông tin người dùng');
    }

    if (user.isActive === false) {
      throw sessionInvalid(
        'Tài khoản của bạn đã bị khóa bởi quản trị viên. Vui lòng liên hệ hỗ trợ.',
      );
    }

    return user;
  }
}
