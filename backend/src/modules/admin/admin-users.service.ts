import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import crypto from 'crypto';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UserEntity } from '../../entities/user.entity.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { likeAny } from '../../common/utils/search.util.js';

@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  async getUsers(role?: string, search?: string) {
    const qb = this.userRepo.createQueryBuilder('user')
      .select([
        'user.id', 'user.name', 'user.email', 'user.role', 
        'user.dob', 'user.gender', 'user.phone', 'user.school',
        'user.isActive', 'user.createdAt'
      ])
      .orderBy('user.createdAt', 'DESC');

    if (role) {
      qb.andWhere('user.role = :role', { role });
    }

    if (search) {
      qb.andWhere(likeAny(['user.name', 'user.email'], 'search'), { search: `%${search}%` });
    }

    return qb.getMany();
  }

  async createUser(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.userRepo.findOneBy({ email });
    if (existing && (existing.isVerified || existing.role === 'ADMIN')) {
      throw new ConflictException('Email này đã được đăng ký tài khoản');
    }

    // A sign-up whose email code never arrived leaves an unverified row; reuse it, as registering again does.
    const id = existing?.id ?? `user-${crypto.randomUUID()}`;
    await this.userRepo.save({
      id,
      email,
      name: dto.name,
      role: dto.role,
      password: await bcrypt.hash(dto.password, 10),
      isVerified: true,
      isActive: true,
      otpCode: null,
      otpExpiresAt: null,
    });

    return { id, email, name: dto.name, role: dto.role };
  }

  /** One bad row must not block the rest of a class list, so every row reports its own result. */
  async createUsers(rows: object[]) {
    const results: { email: string; created: boolean; message?: string }[] = [];
    for (const row of rows) {
      const dto = plainToInstance(CreateUserDto, row);
      const email = typeof dto.email === 'string' ? dto.email.toLowerCase() : '';
      const [invalid] = await validate(dto);
      if (invalid) {
        results.push({ email, created: false, message: Object.values(invalid.constraints ?? {})[0] });
        continue;
      }
      try {
        await this.createUser(dto);
        results.push({ email, created: true });
      } catch (error) {
        if (!(error instanceof ConflictException)) throw error;
        results.push({ email, created: false, message: error.message });
      }
    }
    return results;
  }

  async toggleUserStatus(id: string) {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    if (user.role === 'ADMIN') {
      throw new BadRequestException('Không thể khóa tài khoản Admin');
    }

    user.isActive = !user.isActive;
    await this.userRepo.update(id, { isActive: user.isActive });
    return user;
  }

  async resetUserPassword(id: string, newPassword?: string) {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    if (user.role === 'ADMIN') {
      throw new BadRequestException('Không thể đặt lại mật khẩu của Admin qua API này');
    }

    // No shared default password: an empty value gets a random one-off instead.
    const passwordToSet = newPassword || crypto.randomBytes(9).toString('base64url');
    await this.userRepo.update(id, {
      password: await bcrypt.hash(passwordToSet, 10),
      otpCode: null,
      otpExpiresAt: null,
    });

    return { id, email: user.email, newPassword: passwordToSet };
  }
}
