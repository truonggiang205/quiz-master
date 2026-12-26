import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, HttpException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { AuthService } from '../auth.service.js';
import { AccountAccessService } from '../account-access.service.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { UserEntity } from '../../../entities/user.entity.js';
import { UploadBase64Dto } from '../../upload/dto/upload-base64.dto.js';
import { AllExceptionsFilter } from '../../../common/filters/http-exception.filter.js';

const makeUser = (overrides: Partial<UserEntity> = {}) =>
  Object.assign(new UserEntity(), {
    id: 'u1', name: 'Hà', email: `${crypto.randomUUID()}@test.vn`, role: 'TEACHER',
    isActive: true, isVerified: true, password: 'x', otpCode: null, otpExpiresAt: null, ...overrides,
  });

describe('Account protection', () => {
  let user: UserEntity;
  let mailer: { isConfigured: () => boolean; sendOtpEmail: ReturnType<typeof vi.fn> };
  let service: AuthService;
  const repo: any = {
    findOne: vi.fn(async ({ where }: any) =>
      user && (where.email === user.email || where.id === user.id) ? user : null),
    save: vi.fn(async (value: any) => value),
  };

  beforeEach(() => {
    user = makeUser();
    mailer = { isConfigured: () => true, sendOtpEmail: vi.fn(async () => true) };
    service = new AuthService(repo, mailer as any, { sign: () => 'token' } as any);
  });
  afterEach(() => vi.unstubAllEnvs());

  it('never serialises the password or the OTP, at any depth', () => {
    const json = JSON.stringify({ class: { teacher: makeUser({ password: 'HASH', otpCode: '123456' }) } });
    expect(json).toContain('Hà');
    expect(json).not.toMatch(/HASH|123456|otpExpiresAt|password/);
  });

  it('does not accept a leaked bcrypt hash as the password', async () => {
    user.password = await bcrypt.hash('RealPass1', 4);
    await expect(service.login({ email: user.email, password: user.password })).rejects.toThrow(UnauthorizedException);
    await expect(service.login({ email: user.email, password: 'RealPass1' })).resolves.toMatchObject({ token: 'token' });
  });

  it('still upgrades a legacy plaintext password on login', async () => {
    user.password = 'legacy-pass';
    await service.login({ email: user.email, password: 'legacy-pass' });
    expect(user.password).toMatch(/^\$2/);
  });

  it('reveals that an account is locked only to someone who knows the password', async () => {
    user.password = await bcrypt.hash('RealPass1', 4);
    user.isActive = false;
    await expect(service.login({ email: user.email, password: 'wrong-pass' })).rejects.toThrow(/không chính xác/);
    await expect(service.login({ email: user.email, password: 'RealPass1' })).rejects.toThrow(/bị khóa/);
  });

  it('answers forgot-password identically for unknown emails', async () => {
    const known = await service.forgotPassword({ email: user.email });
    const unknown = await service.forgotPassword({ email: 'nobody@test.vn' });
    expect(Object.keys(unknown)).toEqual(Object.keys(known));
    expect(mailer.sendOtpEmail).toHaveBeenCalledTimes(1);
  });

  it('refuses every email alike when no mail server is configured, and stores nothing', async () => {
    vi.stubEnv('ALLOW_DEV_OTP', '');
    mailer.isConfigured = () => false;
    repo.save.mockClear();
    for (const email of [user.email, 'nobody@test.vn']) {
      await expect(service.forgotPassword({ email })).rejects.toMatchObject({ status: 503 });
      await expect(service.register({ email, name: 'A', password: 'RealPass1' })).rejects.toMatchObject({ status: 503 });
    }
    expect(repo.save).not.toHaveBeenCalled();
    expect(mailer.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('returns the OTP in the response only with an explicit opt-in outside production', async () => {
    mailer.sendOtpEmail.mockResolvedValue(false);
    vi.stubEnv('ALLOW_DEV_OTP', '');
    await expect(service.forgotPassword({ email: user.email })).rejects.toThrow(HttpException);

    vi.stubEnv('ALLOW_DEV_OTP', 'true');
    await expect(service.forgotPassword({ email: user.email })).resolves.toHaveProperty('devOtp');

    vi.stubEnv('NODE_ENV', 'production');
    await expect(service.forgotPassword({ email: user.email })).rejects.toThrow(HttpException);
  });

  it('keeps counting wrong OTPs after a new one is requested', async () => {
    const guess = () => service.resetPassword({ email: user.email, otp: 'wrong', newPassword: 'NewPass1' });
    for (let round = 0; round < 3; round++) {
      await service.forgotPassword({ email: user.email });
      for (let i = 0; i < 5; i++) await expect(guess()).rejects.toThrow(BadRequestException);
    }
    await service.forgotPassword({ email: user.email });
    // Even the right code is refused once the hourly total is used up.
    await expect(
      service.resetPassword({ email: user.email, otp: user.otpCode!, newPassword: 'NewPass1' }),
    ).rejects.toMatchObject({ status: 429 });
  });

  describe('JwtAuthGuard', () => {
    let payload: any;
    const run = async () => {
      const request: any = { headers: { authorization: 'Bearer t' } };
      const guard = new JwtAuthGuard(
        { verifyAsync: async () => payload } as any, undefined, new AccountAccessService(repo));
      await guard.canActivate({ switchToHttp: () => ({ getRequest: () => request }) } as any);
      return request.user;
    };
    beforeEach(() => { payload = AccountAccessService.createPayload(user); });

    it('takes the role from the database, not from the token', async () => {
      user.role = 'STUDENT';
      expect((await run()).role).toBe('STUDENT');
    });

    it('rejects a locked account and marks the session as over', async () => {
      user.isActive = false;
      const error: any = await run().catch((e) => e);
      expect(error.getResponse().error).toBe('SESSION_INVALID');
    });

    it('rejects tokens issued before a password change', async () => {
      user.password = 'changed';
      await expect(run()).rejects.toThrow(UnauthorizedException);
    });

    it('does not turn a database outage into a logout', async () => {
      repo.findOne.mockRejectedValueOnce(new Error('ECONNREFUSED'));
      await expect(run()).rejects.toThrow('ECONNREFUSED');
    });
  });

  it('uploads only inline images, never server paths or URLs', async () => {
    const errors = (image: string, folder?: string) =>
      validate(plainToInstance(UploadBase64Dto, { image, folder })).then((list) => list.length);
    expect(await errors('data:image/jpeg;base64,AAAA', 'quiz-master/avatar')).toBe(0);
    expect(await errors('/app/.env')).toBe(1);
    expect(await errors('https://example.com/a.png')).toBe(1);
    expect(await errors('data:image/jpeg;base64,AAAA', 'quiz-master/../other')).toBe(1);
  });

  it('hides internal error details from the client', () => {
    const json = vi.fn();
    const host: any = { switchToHttp: () => ({ getResponse: () => ({ status: () => ({ json }) }) }) };
    const filter = new AllExceptionsFilter();
    vi.spyOn((filter as any).logger, 'error').mockImplementation(() => undefined);
    filter.catch(new Error("Unknown column 'secret' in 'field list'"), host);
    expect(json.mock.calls[0][0]).toMatchObject({ statusCode: 500, error: 'INTERNAL_ERROR' });
    expect(JSON.stringify(json.mock.calls[0][0])).not.toContain('secret');
  });
});
