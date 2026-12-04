import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { QUEUES, type QueueName, type QueuePayloads } from './queues.js';

/** How long shutdown waits for running jobs before stopping anyway. */
export const JOBS_STOP_TIMEOUT_MS = 10_000;

/**
 * Background jobs on pg-boss, stored in Postgres (its own `pgboss` schema).
 * Requests enqueue work with `send()` and return at once; feature services
 * process it with `work()`, registered in `onApplicationBootstrap` (after the
 * queues exist). A job whose handler throws is retried per its queue's policy
 * (`queues.ts`), and jobs left over from a restart run when the app is back.
 */
@Injectable()
export class JobsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(JobsService.name);

  constructor(@Inject(PgBoss) private readonly boss: PgBoss) {
    // Without a listener, pg-boss's errors (e.g. a lost connection while
    // polling) would crash the process.
    this.boss.on('error', (error) =>
      this.logger.error(`pg-boss: ${error.message}`, error.stack),
    );
  }

  async onModuleInit(): Promise<void> {
    await this.boss.start();
    for (const [name, options] of Object.entries(QUEUES)) {
      // createQueue keeps an existing queue as it is; updateQueue applies
      // changed retry settings to it.
      await this.boss.createQueue(name, options);
      await this.boss.updateQueue(name, options);
    }
  }

  /** Lets running jobs finish (up to JOBS_STOP_TIMEOUT_MS), then stops. */
  async onApplicationShutdown(): Promise<void> {
    await this.boss.stop({ graceful: true, timeout: JOBS_STOP_TIMEOUT_MS });
  }

  /** Enqueues a job; returns its id. */
  async send<Q extends QueueName>(
    queue: Q,
    data: QueuePayloads[Q],
  ): Promise<string | null> {
    return this.boss.send(queue, data);
  }

  /**
   * Runs `handler` for each job on `queue`, one at a time. A handler that
   * throws fails the job, which is retried per the queue's policy.
   */
  async work<Q extends QueueName>(
    queue: Q,
    handler: (data: QueuePayloads[Q]) => Promise<void>,
  ): Promise<void> {
    await this.boss.work<QueuePayloads[Q]>(queue, async (jobs) => {
      for (const job of jobs) {
        try {
          await handler(job.data);
        } catch (error) {
          this.logger.warn(
            `Job ${job.id} on ${queue} failed (it is retried while attempts remain): ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
          throw error;
        }
      }
    });
  }
}
