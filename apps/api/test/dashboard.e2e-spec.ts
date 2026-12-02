import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { dashboardStatsSchema } from '@helpdesk/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { AppModule } from './../src/app.module.js';
import { DashboardService } from './../src/dashboard/dashboard.service.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { CreatedSessions } from './sessions.js';

const agent = inject('seedUser');

/**
 * The period figures are computed in SQL, so they're checked against the
 * database: fixture tickets live in early 2001, a window nothing else uses,
 * and the service is asked for that window directly. (The "open" figures are
 * global by design and covered by the unit tests.)
 */
describe('Dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const sessions = new CreatedSessions();
  const run = randomUUID().slice(0, 8);
  const domain = `@dash-${run}.example.com`;
  /** "Now" for the 2001 window: the period is Jan 8–14, previous Jan 1–7. */
  const now = new Date('2001-01-14T12:00:00.000Z');
  const at = (iso: string) => new Date(`2001-01-${iso}Z`);

  async function ticket(
    key: string,
    createdAt: Date,
    {
      repliedAt,
      resolvedAt,
      category = 'general_question',
    }: {
      repliedAt?: Date;
      resolvedAt?: Date;
      category?: 'general_question' | 'refund_request' | null;
    } = {},
  ) {
    await prisma.ticket.create({
      data: {
        subject: `${key} ${run}`,
        requesterEmail: `${key}${domain}`,
        status: resolvedAt ? 'resolved' : 'open',
        category,
        createdAt,
        resolvedAt,
        messages: {
          create: [
            {
              direction: 'inbound',
              senderType: 'customer',
              fromEmail: `${key}${domain}`,
              subject: key,
              createdAt,
            },
            ...(repliedAt
              ? [
                  {
                    direction: 'outbound' as const,
                    senderType: 'agent' as const,
                    fromEmail: 'support@example.com',
                    subject: `Re: ${key}`,
                    createdAt: repliedAt,
                  },
                ]
              : []),
          ],
        },
      },
    });
  }

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication({ bodyParser: false });
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);

    // Previous period (Jan 1–7): replied after 2h, resolved after 10h.
    await ticket('prev', at('03T10:00:00'), {
      repliedAt: at('03T12:00:00'),
      resolvedAt: at('03T20:00:00'),
    });
    // This period (Jan 8–14).
    await ticket('a', at('08T09:00:00'), {
      repliedAt: at('08T09:30:00'), // 30 min
      resolvedAt: at('09T09:00:00'), // 24 h
      category: 'refund_request',
    });
    await ticket('b', at('08T15:00:00'), {
      repliedAt: at('08T16:30:00'), // 90 min
      resolvedAt: at('08T19:00:00'), // 4 h
    });
    await ticket('c', at('10T11:00:00'), {
      repliedAt: at('10T14:00:00'), // 180 min
      category: null,
    });
    await ticket('d', at('14T08:00:00')); // unanswered
  });

  afterAll(async () => {
    await prisma.ticket.deleteMany({
      where: { requesterEmail: { endsWith: domain } },
    });
    await sessions.deleteAll(prisma);
    await app.close();
  });

  it('counts new tickets per period and per day', async () => {
    const stats = await app.get(DashboardService).stats(7, now);
    expect(stats.newTickets).toEqual({ count: 4, previousCount: 1 });
    expect(stats.volume).toEqual([
      { date: '2001-01-08', created: 2, resolved: 1 },
      { date: '2001-01-09', created: 0, resolved: 1 },
      { date: '2001-01-10', created: 1, resolved: 0 },
      { date: '2001-01-11', created: 0, resolved: 0 },
      { date: '2001-01-12', created: 0, resolved: 0 },
      { date: '2001-01-13', created: 0, resolved: 0 },
      { date: '2001-01-14', created: 1, resolved: 0 },
    ]);
  });

  it('takes medians of first response and resolution, for both periods', async () => {
    const stats = await app.get(DashboardService).stats(7, now);
    // 30, 90, 180 minutes; the unanswered ticket is left out.
    expect(stats.firstResponse).toEqual({ minutes: 90, previousMinutes: 120 });
    // 24 h and 4 h -> 14 h; previous 10 h.
    expect(stats.resolution).toEqual({ minutes: 840, previousMinutes: 600 });
  });

  it('breaks the period down by category', async () => {
    const stats = await app.get(DashboardService).stats(7, now);
    expect(stats.categories).toEqual([
      { category: 'general_question', count: 2 },
      { category: 'technical_question', count: 0 },
      { category: 'refund_request', count: 1 },
      { category: 'unclassified', count: 1 },
    ]);
  });

  describe('GET /api/dashboard/stats', () => {
    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .get('/api/dashboard/stats')
        .expect(401);
    });

    it('returns the stats for an agent, 30 days by default', async () => {
      const signIn = await request(app.getHttpServer())
        .post('/api/auth/sign-in/email')
        .send({ email: agent.email, password: agent.password })
        .expect(200);
      const cookie = sessions.track(
        signIn
          .get('Set-Cookie')!
          .find((c) => c.includes('session_token='))!
          .split(';')[0]!,
      );

      const res = await request(app.getHttpServer())
        .get('/api/dashboard/stats')
        .set('Cookie', cookie)
        .expect(200);
      const stats = dashboardStatsSchema.parse(res.body);
      expect(stats.period.days).toBe(30);
      expect(stats.volume).toHaveLength(30);

      await request(app.getHttpServer())
        .get('/api/dashboard/stats?days=14')
        .set('Cookie', cookie)
        .expect(400);
    });
  });
});
