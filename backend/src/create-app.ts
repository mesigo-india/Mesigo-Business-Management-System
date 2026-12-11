import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { getConfig } from './config';
import { AppExceptionFilter, originGuard, securityHeaders } from './errors';

export async function createApp() {
  const config = getConfig();
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.use(securityHeaders);
  app.use(originGuard);
  app.enableCors({ origin: config.webOrigin, credentials: true });
  app.useGlobalFilters(new AppExceptionFilter());
  await app.init();
  return app;
}
