import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UserEntity } from '../../entities/user.entity.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { MailerModule } from '../mailer/mailer.module.js';
import { ThrottlerModule } from '@nestjs/throttler';
import { AccountAccessService } from './account-access.service.js';
import { authThrottlerOptions } from './auth-throttle.js';
import { getJwtSecret } from '../../common/config/jwt.config.js';
import { JwtStrategy } from '../../common/guards/jwt.strategy.js';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity]), 
    MailerModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      useFactory: () => ({ secret: getJwtSecret(), signOptions: { expiresIn: '1d' } }),
    }),
    ThrottlerModule.forRootAsync({ useFactory: authThrottlerOptions }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AccountAccessService, JwtStrategy],
  exports: [AuthService, AccountAccessService, PassportModule, JwtModule],
})
export class AuthModule {}
