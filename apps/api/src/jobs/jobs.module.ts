import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PgBoss } from 'pg-boss';
import type { Env } from '../config/env.js';
import { JobsService } from './jobs.service.js';

/** Background jobs (pg-boss), available everywhere through `JobsService`. */
@Global()
@Module({
  providers: [
    {
      provide: PgBoss,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new PgBoss({
          connectionString: config.get('DATABASE_URL', { infer: true }),
          // A small pool: jobs run one at a time per queue.
          max: 4,
        }),
    },
    JobsService,
  ],
  exports: [JobsService],
})
export class JobsModule {}
