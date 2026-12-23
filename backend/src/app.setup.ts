import { INestApplication, ValidationPipe } from '@nestjs/common';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import { createCorsOptions } from './common/config/cors.config.js';

export function isApiDocsEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true';
}

/** Everything that shapes HTTP behaviour, shared by the server and the integration tests. */
export function configureHttpApp(app: INestApplication): void {
  // Number of reverse proxies in front of the app. Without it every visitor
  // appears to share the proxy's address, which the login rate limit counts by.
  const trustedProxies = Number(process.env.TRUST_PROXY);
  if (Number.isInteger(trustedProxies) && trustedProxies > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustedProxies);
  }

  app.use(
    helmet({
      // Swagger UI needs inline assets; the JSON API itself needs none.
      contentSecurityPolicy: isApiDocsEnabled() ? false : undefined,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // Global prefix
  app.setGlobalPrefix('api');

  app.enableCors(createCorsOptions());

  // Global Pipes & Filters
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ extended: true, limit: '50mb' }));
}
