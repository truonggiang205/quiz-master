import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import crypto from 'crypto';
import { UserEntity } from '../../entities/user.entity.js';
import { getJwtSecret } from '../../common/config/jwt.config.js';
import { sessionInvalid } from '../../common/errors.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
  name: string;
  /** Fingerprint of the password in force when the token was issued. */
  pwf?: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserEntity['role'];
  name: string;
}

/** Decides whether a correctly signed token still belongs to a usable account. */
@Injectable()
export class AccountAccessService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  static passwordFingerprint(passwordHash: string): string {
    return crypto.createHmac('sha256', getJwtSecret()).update(passwordHash).digest('base64url').slice(0, 22);
  }

  static createPayload(user: Pick<UserEntity, 'id' | 'email' | 'role' | 'name' | 'password'>): AccessTokenPayload {
    return {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      pwf: AccountAccessService.passwordFingerprint(user.password),
    };
  }

  async resolve(payload: Partial<AccessTokenPayload>): Promise<AuthenticatedUser> {
    if (!payload?.sub) throw sessionInvalid('Phiên đăng nhập không hợp lệ');

    const user = await this.userRepo.findOne({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, name: true, isActive: true, password: true },
    });
    if (!user) throw sessionInvalid('Phiên đăng nhập không hợp lệ');
    if (user.isActive === false) {
      throw sessionInvalid('Tài khoản của bạn đã bị khóa bởi quản trị viên. Vui lòng liên hệ hỗ trợ.');
    }
    // Tokens issued before fingerprints existed carry no claim; they expire within a day.
    if (payload.pwf && payload.pwf !== AccountAccessService.passwordFingerprint(user.password)) {
      throw sessionInvalid('Mật khẩu đã được thay đổi. Vui lòng đăng nhập lại.');
    }

    return { id: user.id, email: user.email, role: user.role, name: user.name };
  }
}
