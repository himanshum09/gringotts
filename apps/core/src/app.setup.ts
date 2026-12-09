import { NestPinoLogger } from '@fin-folio/o11y/nestjs';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const corsOrigins = config.get<string[]>('app.corsOrigins') ?? ['http://localhost:5173'];

  // Trust the first reverse proxy hop (Render / Railway / Vercel) so req.ip and HTTPS detection work accurately
  const httpServer = app.getHttpAdapter().getInstance() as {
    set?: (key: string, value: unknown) => void;
  };
  httpServer.set?.('trust proxy', 1);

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
