import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { useApiDocs } from './api-docs.js';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.js';
import { useSecurityHeaders } from './security-headers.js';

async function bootstrap() {
  // better-auth reads the raw request body on /api/auth/*; AuthModule re-adds
  // the JSON and urlencoded parsers for every other route.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.setGlobalPrefix('api');
  useSecurityHeaders(app);
  app.enableShutdownHooks();

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  // Swagger UI at /api/docs. Never in production: its routes skip the
  // guards, so they would describe the API to anyone.
  if (config.get('NODE_ENV', { infer: true }) !== 'production') {
    useApiDocs(app);
  }
  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
