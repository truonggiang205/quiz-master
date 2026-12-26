import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import crypto from 'crypto';
import { UserEntity } from '../../entities/user.entity.js';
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
