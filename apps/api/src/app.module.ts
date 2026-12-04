import { AiModule } from '@nestjs/ai';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { aiOptions } from './ai/ai-options.js';
import { createAuth } from './auth/auth.js';
import { validateEnv, type Env } from './config/env.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { EmailModule } from './email/email.module.js';
import { isJsonOutsideInboundWebhook } from './email/inbound-body-parser.js';
import { HealthModule } from './health/health.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PrismaService } from './prisma/prisma.service.js';
import { TicketsModule } from './tickets/tickets.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    // Mounts better-auth on /api/auth/* and registers a global AuthGuard:
    // routes require a session unless marked @AllowAnonymous().
    AuthModule.forRootAsync({
      inject: [PrismaService, ConfigService],
      useFactory: (
        prisma: PrismaService,
        config: ConfigService<Env, true>,
      ) => ({
        auth: createAuth(prisma, {
          NODE_ENV: config.get('NODE_ENV', { infer: true }),
          BETTER_AUTH_SECRET: config.get('BETTER_AUTH_SECRET', { infer: true }),
          BETTER_AUTH_URL: config.get('BETTER_AUTH_URL', { infer: true }),
          WEB_ORIGIN: config.get('WEB_ORIGIN', { infer: true }),
          CLIENT_IP_HEADER: config.get('CLIENT_IP_HEADER', { infer: true }),
          TRUSTED_PROXIES: config.get('TRUSTED_PROXIES', { infer: true }),
        }),
        // The inbound email webhook has its own parser with a larger limit
        // (EmailModule); everything else keeps the default 100 KB.
        bodyParser: { json: { type: isJsonOutsideInboundWebhook } },
      }),
    }),
    // Language models (Claude), injected as AiService (src/ai/ai-options.ts).
    AiModule.forRootAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        aiOptions(config.get('ANTHROPIC_API_KEY', { infer: true })),
    }),
    // Background jobs (pg-boss in Postgres), injected as JobsService.
    JobsModule,
    HealthModule,
    UsersModule,
    EmailModule,
    TicketsModule,
    DashboardModule,
  ],
})
export class AppModule {}
