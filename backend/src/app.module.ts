import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import dotenv from 'dotenv';
import {
  UserEntity,
  QuizEntity,
  QuestionEntity,
  SubmissionEntity,
  QuizAttemptEntity,
  ClassEntity,
} from './entities/index.js';
import { NotificationEntity } from './entities/notification.entity.js';
import { AppealEntity } from './entities/appeal.entity.js';
import { ConversationEntity, MessageEntity } from './entities/chat.entity.js';
import { BugReportEntity } from './entities/bug-report.entity.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { QuizzesModule } from './modules/quizzes/quizzes.module.js';
import { QuestionsModule } from './modules/questions/questions.module.js';
import { SubmissionsModule } from './modules/submissions/submissions.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { UploadModule } from './modules/upload/upload.module.js';
import { ClassroomsModule } from './modules/classrooms/classrooms.module.js';
import { StudentsModule } from './modules/students/students.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { AppealsModule } from './modules/appeals/appeals.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { BugReportModule } from './modules/bug-report/bug-report.module.js';
import { GradingModule } from './modules/grading/grading.module.js';
import { EssayRubricEntity } from './modules/grading/entities/essay-rubric.entity.js';
import { GradingResultEntity } from './modules/grading/entities/grading-result.entity.js';
import {
  LessonEntity,
  LessonParticipantEntity,
  LearningLogEntity,
  ScoreRecordEntity,
  TuitionItemEntity,
  TuitionAdjustmentEntity,
  TuitionPaymentEntity,
} from './modules/teaching/entities/index.js';
import { TeacherStudentEntity } from './modules/students/entities/teacher-student.entity.js';
import { TeachingModule } from './modules/teaching/teaching.module.js';
import { SystemSettingEntity } from './modules/system/system-setting.entity.js';
import { databaseSsl } from './common/config/database-ssl.config.js';
import { SystemSettingsModule } from './modules/system/system-settings.module.js';
import { LoggerMiddleware } from './common/middleware/logger.middleware.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

dotenv.config();

if (process.env.NODE_ENV === 'production') {
  const missing = ['DB_HOST', 'DB_PORT', 'DB_USERNAME', 'DB_PASSWORD', 'DB_DATABASE', 'JWT_SECRET']
    .filter((name) => !process.env[name]?.trim());
  if (missing.length) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
  }
}

const synchronizeRequested = process.env.DB_SYNCHRONIZE === 'true';
if (synchronizeRequested) {
  throw new Error('DB_SYNCHRONIZE is disabled. Apply an explicit, reviewed migration to an independently verified local/test database instead.');
}

@Module({
  controllers: [AppController],
  providers: [AppService],
  imports: [
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      username: process.env.DB_USERNAME || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_DATABASE || 'quizmaster',
      ssl: databaseSsl(),
      // Cloud gateways silently drop idle connections (TiDB Cloud after 340 s),
      // so close them first instead of handing a dead one to a request.
      extra: { maxIdle: 0, idleTimeout: 60_000 },
      entities: [
        UserEntity,
        QuizEntity,
        QuestionEntity,
        SubmissionEntity,
        QuizAttemptEntity,
        ClassEntity,
        NotificationEntity,
        AppealEntity,
        ConversationEntity,
        MessageEntity,
        BugReportEntity,
        EssayRubricEntity,
        GradingResultEntity,
        LessonEntity,
        LessonParticipantEntity,
        LearningLogEntity,
        ScoreRecordEntity,
        TuitionItemEntity,
        TuitionAdjustmentEntity,
        TuitionPaymentEntity,
        TeacherStudentEntity,
        SystemSettingEntity,
      ],
      // Schema changes must always be deployed through explicit migrations.
      synchronize: false,
      logging: false,
    }),
    SystemSettingsModule,
    AuthModule,
    UsersModule,
    QuizzesModule,
    QuestionsModule,
    SubmissionsModule,
    DashboardModule,
    UploadModule,
    ClassroomsModule,
    StudentsModule,
    AdminModule,
    NotificationsModule,
    AppealsModule,
    ChatModule,
    BugReportModule,
    GradingModule,
    TeachingModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('{*path}');
  }
}
