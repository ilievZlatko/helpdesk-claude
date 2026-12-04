import { Logger } from '@nestjs/common';
import type { Job, PgBoss } from 'pg-boss';
import { JOBS_STOP_TIMEOUT_MS, JobsService } from './jobs.service.js';
import { CLASSIFY_TICKET_QUEUE, QUEUES } from './queues.js';

function fakeBoss() {
  return {
    on: vi.fn(),
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    createQueue: vi.fn().mockResolvedValue(undefined),
    updateQueue: vi.fn().mockResolvedValue(undefined),
    send: vi.fn().mockResolvedValue('job_1'),
    work: vi.fn().mockResolvedValue('worker_1'),
  };
}

function job(id: string, ticketId: string) {
  return { id, data: { ticketId } } as Job<{ ticketId: string }>;
}

describe('JobsService', () => {
  let boss: ReturnType<typeof fakeBoss>;
  let jobs: JobsService;

  beforeEach(() => {
    boss = fakeBoss();
    jobs = new JobsService(boss as unknown as PgBoss);
  });

  it('starts pg-boss, then creates and updates every queue', async () => {
    await jobs.onModuleInit();

    expect(boss.start).toHaveBeenCalledOnce();
    const options = QUEUES[CLASSIFY_TICKET_QUEUE];
    expect(boss.createQueue).toHaveBeenCalledWith(
      CLASSIFY_TICKET_QUEUE,
      options,
    );
    expect(boss.updateQueue).toHaveBeenCalledWith(
      CLASSIFY_TICKET_QUEUE,
      options,
    );
    expect(boss.start.mock.invocationCallOrder[0]).toBeLessThan(
      boss.createQueue.mock.invocationCallOrder[0]!,
    );
  });

  it('stops gracefully on shutdown', async () => {
    await jobs.onApplicationShutdown();

    expect(boss.stop).toHaveBeenCalledWith({
      graceful: true,
      timeout: JOBS_STOP_TIMEOUT_MS,
    });
  });

  it('logs pg-boss errors instead of crashing', () => {
    const logError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    const [event, listener] = boss.on.mock.calls[0] as [
      string,
      (error: Error) => void,
    ];

    expect(event).toBe('error');
    listener(new Error('connection lost'));

    expect(logError).toHaveBeenCalledWith(
      'pg-boss: connection lost',
      expect.any(String),
    );
    logError.mockRestore();
  });

  it('sends a job to its queue', async () => {
    await expect(
      jobs.send(CLASSIFY_TICKET_QUEUE, { ticketId: 't_1' }),
    ).resolves.toBe('job_1');
    expect(boss.send).toHaveBeenCalledWith(CLASSIFY_TICKET_QUEUE, {
      ticketId: 't_1',
    });
  });

  it("runs the handler with each job's data", async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    await jobs.work(CLASSIFY_TICKET_QUEUE, handler);

    const [queue, run] = boss.work.mock.calls[0] as [
      string,
      (batch: Job<{ ticketId: string }>[]) => Promise<void>,
    ];
    expect(queue).toBe(CLASSIFY_TICKET_QUEUE);
    await run([job('j_1', 't_1'), job('j_2', 't_2')]);

    expect(handler.mock.calls).toEqual([
      [{ ticketId: 't_1' }],
      [{ ticketId: 't_2' }],
    ]);
  });

  it('logs and rethrows a failure, so pg-boss retries the job', async () => {
    const logWarn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});
    const failure = new Error('model unavailable');
    await jobs.work(CLASSIFY_TICKET_QUEUE, () => Promise.reject(failure));
    const run = boss.work.mock.calls[0]![1] as (
      batch: Job<{ ticketId: string }>[],
    ) => Promise<void>;

    await expect(run([job('j_1', 't_1')])).rejects.toBe(failure);
    await expect(
      jobs
        .work(CLASSIFY_TICKET_QUEUE, () => Promise.reject('down'))
        .then(() =>
          (boss.work.mock.calls[1]![1] as typeof run)([job('j_2', 't_2')]),
        ),
    ).rejects.toBe('down');

    expect(logWarn).toHaveBeenCalledWith(
      `Job j_1 on ${CLASSIFY_TICKET_QUEUE} failed (it is retried while attempts remain): model unavailable`,
    );
    expect(logWarn).toHaveBeenCalledWith(
      `Job j_2 on ${CLASSIFY_TICKET_QUEUE} failed (it is retried while attempts remain): down`,
    );
    logWarn.mockRestore();
  });
});
