import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { configureHttpApp, isApiDocsEnabled } from './app.setup.js';

async function bootstrap() {
  // Schema/data migrations are deliberately separate operational commands.
  // Starting an application instance must never change production data or DDL.
  const app = await NestFactory.create(AppModule);
  const docsEnabled = isApiDocsEnabled();

  configureHttpApp(app);

  // The API map stays private in production unless it is asked for.
  if (docsEnabled) {
    const config = new DocumentBuilder()
      .setTitle('QuizMaster API Documentation')
      .setDescription(
        'Hệ thống REST API cho nền tảng thi trắc nghiệm trực tuyến QuizMaster (Teacher & Student)',
      )
      .setVersion('1.0')
      .addTag('Auth', 'Xác thực và phân quyền tài khoản')
      .addTag('Users', 'Quản lý thông tin tài khoản người dùng')
      .addTag('Quizzes', 'Quản lý bài kiểm tra trắc nghiệm')
      .addTag('Questions', 'Quản lý ngân hàng câu hỏi và câu hỏi đề thi')
      .addTag('Submissions', 'Phòng thi, nộp bài, tính điểm và công bố đáp án')
      .addTag('Dashboard', 'Thống kê tổng quan cho Giáo viên và Học sinh')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`🚀 QuizMaster Backend is running on: http://localhost:${port}`);
  if (docsEnabled) console.log(`📚 Swagger API Docs available at: http://localhost:${port}/api/docs`);
}

bootstrap();
