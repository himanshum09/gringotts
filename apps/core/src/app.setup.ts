import { NestPinoLogger } from '@fin-folio/o11y/nestjs';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const corsOrigins = config.get<string[]>('app.corsOrigins') ?? ['http://localhost:5173'];

  app.useLogger(app.get(NestPinoLogger));
  app.use(cookieParser());
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });
  app.setGlobalPrefix('api', {
    exclude: ['health'],
  });
  app.enableShutdownHooks();
}
