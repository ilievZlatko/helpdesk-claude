import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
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
  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
