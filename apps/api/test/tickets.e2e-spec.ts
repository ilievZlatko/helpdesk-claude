import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  TicketCategory,
  TicketPriority,
  TicketStatus,
  ticketAssigneesResponseSchema,
  ticketDetailSchema,
  ticketListResponseSchema,
} from '@helpdesk/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { AppModule } from './../src/app.module.js';
import { InboundEmailService } from './../src/email/inbound-email.service.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { CreatedSessions } from './sessions.js';

// Created by test/global-setup.ts before any e2e file runs.
const agent = inject('seedUser');

describe('Tickets (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cookie: string;
  let agentId: string;
  const sessions = new CreatedSessions();
  /**
   * Every ticket here has a requester on this run's domain, and every query
   * searches for it, so tickets from the seed or other files don't interfere.
   */
  const run = randomUUID().slice(0, 8);
  const domain = `@run-${run}.example.com`;

  /** Five tickets, created a minute apart (oldest first). */
  const fixtures = [
    {
      key: 'a',
      status: TicketStatus.Open,
      priority: TicketPriority.Low,
      category: TicketCategory.GeneralQuestion,
      mine: true,
    },
    {
      key: 'b',
      status: TicketStatus.Open,
      priority: TicketPriority.Urgent,
      category: null,
      mine: false,
    },
    {
      key: 'c',
      status: TicketStatus.Resolved,
      priority: TicketPriority.High,
      category: TicketCategory.RefundRequest,
      mine: true,
    },
    {
      key: 'd',
      status: TicketStatus.Closed,
      priority: TicketPriority.Normal,
      category: TicketCategory.TechnicalQuestion,
      mine: false,
    },
    {
      key: 'e',
      status: TicketStatus.Open,
      priority: TicketPriority.High,
      category: TicketCategory.TechnicalQuestion,
      mine: false,
    },
  ];

  async function list(params: Record<string, string> = {}) {
    const res = await request(app.getHttpServer())
      .get('/api/tickets')
      .query({ search: domain, ...params })
      .set('Cookie', cookie)
      .expect(200);
    return ticketListResponseSchema.parse(res.body);
  }

  const keys = (page: { tickets: { subject: string }[] }) =>
    page.tickets.map((t) => t.subject.replace(` ${run}`, ''));

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication({ bodyParser: false });
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);

    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .send({ email: agent.email, password: agent.password })
      .expect(200);
    cookie = sessions.track(
      res
        .get('Set-Cookie')!
        .find((c) => c.includes('session_token='))!
        .split(';')[0]!,
    );
    agentId = (
      await prisma.user.findUniqueOrThrow({ where: { email: agent.email } })
    ).id;

    const start = Date.now() - 60 * 60 * 1000;
    for (const [i, f] of fixtures.entries()) {
      // The oldest ticket is from 10 days ago, for the createdWithin filter.
      const createdAt =
        i === 0
          ? new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
          : new Date(start + i * 60_000);
      await prisma.ticket.create({
        data: {
          subject: `${f.key} ${run}`,
          status: f.status,
          priority: f.priority,
          category: f.category,
          requesterEmail: `student-${f.key}${domain}`,
          requesterName: `Student ${f.key.toUpperCase()}`,
          assigneeId: f.mine ? agentId : null,
          createdAt,
          messages: {
            create: {
              direction: 'inbound',
              senderType: 'customer',
              fromEmail: `student-${f.key}${domain}`,
              subject: `${f.key} ${run}`,
              textBody: 'Hello',
            },
          },
        },
      });
    }
  });

  afterAll(async () => {
    await prisma.ticket.deleteMany({
      where: { requesterEmail: { endsWith: domain } },
    });
    await sessions.deleteAll(prisma);
    await app.close();
  });

  it('returns 401 without a session', async () => {
    await request(app.getHttpServer()).get('/api/tickets').expect(401);
  });

  it('returns 400 for an invalid query', async () => {
    await request(app.getHttpServer())
      .get('/api/tickets')
      .query({ status: 'pending' })
      .set('Cookie', cookie)
      .expect(400);
  });

  it('lists tickets newest first by default', async () => {
    const page = await list();
    expect(keys(page)).toEqual(['e', 'd', 'c', 'b', 'a']);
    expect(page).toMatchObject({ total: 5, page: 1, pageSize: 10 });
    expect(page.tickets[2]).toMatchObject({
      status: 'resolved',
      priority: 'high',
      category: 'refund_request',
      requesterName: 'Student C',
      assignee: { id: agentId, name: agent.name },
      messageCount: 1,
    });
  });

  it('pages through the results', async () => {
    const second = await list({ page: '2', pageSize: '2' });
    expect(keys(second)).toEqual(['c', 'b']);
    expect(second.total).toBe(5);
    expect((await list({ page: '4', pageSize: '2' })).tickets).toEqual([]);
  });

  it('sorts by priority, most urgent first, newest first within one', async () => {
    expect(keys(await list({ sort: 'priority' }))).toEqual([
      'b',
      'e',
      'c',
      'd',
      'a',
    ]);
    expect(keys(await list({ sort: 'createdAt', order: 'asc' }))).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
  });

  it.each([
    [{ sort: 'subject', order: 'asc' }, ['a', 'b', 'c', 'd', 'e']],
    // open, resolved, closed (workflow order); newest first within one.
    [{ sort: 'status', order: 'asc' }, ['e', 'b', 'a', 'c', 'd']],
    // Grouped in the enum's order (general, technical, refund);
    // unclassified last in both directions.
    [{ sort: 'category', order: 'asc' }, ['a', 'e', 'd', 'c', 'b']],
    [{ sort: 'category', order: 'desc' }, ['c', 'e', 'd', 'a', 'b']],
    // Assigned (by name) first, then the queue.
    [{ sort: 'assignee', order: 'asc' }, ['c', 'a', 'e', 'd', 'b']],
  ])('sorts by %o', async (params, expected) => {
    expect(keys(await list(params))).toEqual(expected);
  });

  it.each([
    [{ createdWithin: '7' }, ['e', 'd', 'c', 'b']],
    [{ status: 'open' }, ['e', 'b', 'a']],
    [{ priority: 'high' }, ['e', 'c']],
    [{ category: 'technical_question' }, ['e', 'd']],
    [{ category: 'unclassified' }, ['b']],
    [{ assignee: 'me' }, ['c', 'a']],
    [{ assignee: 'unassigned' }, ['e', 'd', 'b']],
    [{ status: 'open', assignee: 'unassigned' }, ['e', 'b']],
  ])('filters by %o', async (params, expected) => {
    const page = await list(params);
    expect(keys(page)).toEqual(expected);
    expect(page.total).toBe(expected.length);
  });

  it('searches requester names and emails', async () => {
    expect(
      keys(await list({ search: `student-c${domain}`.toUpperCase() })),
    ).toEqual(['c']);
  });

  describe('POST /api/tickets/:id/replies', () => {
    const student = `reply-${run}@uni.example`;

    /** An open, unassigned ticket with the student's first email. */
    async function withThread(test: (id: string) => Promise<void>) {
      const { id } = await prisma.ticket.create({
        data: {
          subject: `reply ${run}`,
          requesterEmail: student,
          requesterName: 'Reply Student',
          messages: {
            create: {
              direction: 'inbound',
              senderType: 'customer',
              messageId: `<first-${run}@uni.example>`,
              fromEmail: student,
              subject: `reply ${run}`,
              textBody: 'Hello, I need help.',
            },
          },
        },
        select: { id: true },
      });
      try {
        await test(id);
      } finally {
        await prisma.ticket.delete({ where: { id } });
      }
    }

    const reply = (id: string, body: unknown) =>
      request(app.getHttpServer())
        .post(`/api/tickets/${id}/replies`)
        .set('Cookie', cookie)
        .send(body as object);

    it('adds the reply, assigns the ticket and threads the answer back', () =>
      withThread(async (id) => {
        const ticket = ticketDetailSchema.parse(
          (await reply(id, { body: '  Try resetting it.  ' }).expect(201)).body,
        );
        expect(ticket.assignee?.id).toBe(agentId);
        expect(ticket.messageCount).toBe(2);
        expect(ticket.messages.at(-1)).toMatchObject({
          direction: 'outbound',
          senderType: 'agent',
          textBody: 'Try resetting it.',
          subject: `Re: reply ${run}`,
          author: { id: agentId },
          deliveryStatus: 'pending',
        });

        const stored = await prisma.message.findFirstOrThrow({
          where: { ticketId: id, direction: 'outbound' },
        });
        expect(stored.inReplyTo).toBe(`<first-${run}@uni.example>`);
        expect(stored.references).toEqual([`<first-${run}@uni.example>`]);

        // The student answers the reply: it lands in the same ticket.
        const answer = await app.get(InboundEmailService).receive({
          messageId: `<answer-${run}@uni.example>`,
          inReplyTo: stored.messageId,
          references: [...stored.references, stored.messageId!],
          fromEmail: student,
          fromName: 'Reply Student',
          subject: `Re: reply ${run}`,
          textBody: 'That worked, thanks!',
          htmlBody: null,
          headers: [],
          attachments: [],
          sentAt: null,
          isAutomated: false,
        });
        expect(answer).toEqual({ outcome: 'appended', ticketId: id });
      }));

    it('returns 400 for a blank reply', () =>
      withThread(async (id) => {
        await reply(id, { body: '   ' }).expect(400);
      }));

    it('returns 409 for a closed ticket', () =>
      withThread(async (id) => {
        await prisma.ticket.update({
          where: { id },
          data: { status: 'closed' },
        });
        await reply(id, { body: 'Hello' }).expect(409);
      }));

    it('returns 404 for an unknown ticket', async () => {
      await reply('00000000-0000-7000-8000-000000000000', {
        body: 'Hello',
      }).expect(404);
    });

    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .post('/api/tickets/00000000-0000-7000-8000-000000000000/replies')
        .send({ body: 'Hello' })
        .expect(401);
    });
  });

  describe('POST /api/tickets/:id/replies/polish', () => {
    // Only cases that never reach the model: a real key may be configured.
    it('returns 400 for a blank draft', async () => {
      await request(app.getHttpServer())
        .post(
          '/api/tickets/00000000-0000-7000-8000-000000000000/replies/polish',
        )
        .set('Cookie', cookie)
        .send({ body: '   ' })
        .expect(400);
    });

    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .post(
          '/api/tickets/00000000-0000-7000-8000-000000000000/replies/polish',
        )
        .send({ body: 'Hello' })
        .expect(401);
    });
  });

  describe('POST /api/tickets/:id/summary', () => {
    // Only a case that never reaches the model: a real key may be configured.
    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .post('/api/tickets/00000000-0000-7000-8000-000000000000/summary')
        .expect(401);
    });
  });

  describe('PATCH /api/tickets/:id', () => {
    /** A ticket outside the list fixtures, removed after the test. */
    async function withTicket(test: (id: string) => Promise<void>) {
      const { id } = await prisma.ticket.create({
        data: {
          subject: `assign ${run}`,
          requesterEmail: `assign-${run}@example.org`,
        },
        select: { id: true },
      });
      try {
        await test(id);
      } finally {
        await prisma.ticket.delete({ where: { id } });
      }
    }

    const patch = (id: string, body: unknown) =>
      request(app.getHttpServer())
        .patch(`/api/tickets/${id}`)
        .set('Cookie', cookie)
        .send(body as object);

    it('assigns a ticket and puts it back in the queue', () =>
      withTicket(async (id) => {
        const assigned = ticketDetailSchema.parse(
          (await patch(id, { assigneeId: agentId }).expect(200)).body,
        );
        expect(assigned.assignee).toEqual({ id: agentId, name: agent.name });
        expect(
          (await prisma.ticket.findUniqueOrThrow({ where: { id } })).assigneeId,
        ).toBe(agentId);

        const unassigned = ticketDetailSchema.parse(
          (await patch(id, { assigneeId: null }).expect(200)).body,
        );
        expect(unassigned.assignee).toBeNull();
      }));

    it('resolves, reopens and closes a ticket, stamping the times', () =>
      withTicket(async (id) => {
        const resolved = ticketDetailSchema.parse(
          (await patch(id, { status: 'resolved' }).expect(200)).body,
        );
        expect(resolved.status).toBe('resolved');
        expect(resolved.resolvedAt).not.toBeNull();

        const reopened = ticketDetailSchema.parse(
          (await patch(id, { status: 'open' }).expect(200)).body,
        );
        expect(reopened).toMatchObject({ status: 'open', resolvedAt: null });

        await patch(id, { status: 'resolved' }).expect(200);
        const closed = ticketDetailSchema.parse(
          (await patch(id, { status: 'closed' }).expect(200)).body,
        );
        expect(closed.status).toBe('closed');
        expect(closed.closedAt).not.toBeNull();

        // Closed is final.
        await patch(id, { status: 'open' }).expect(409);
      }));

    it('closes an open ticket directly', () =>
      withTicket(async (id) => {
        const closed = ticketDetailSchema.parse(
          (await patch(id, { status: 'closed' }).expect(200)).body,
        );
        expect(closed).toMatchObject({ status: 'closed', resolvedAt: null });
        expect(closed.closedAt).not.toBeNull();
      }));

    it('sets the category', () =>
      withTicket(async (id) => {
        const ticket = ticketDetailSchema.parse(
          (await patch(id, { category: 'refund_request' }).expect(200)).body,
        );
        expect(ticket.category).toBe('refund_request');
      }));

    it('returns 400 for a user who cannot be assigned', () =>
      withTicket(async (id) => {
        await patch(id, { assigneeId: 'no-such-user' }).expect(400);
      }));

    it('returns 400 for an invalid body', () =>
      withTicket(async (id) => {
        await patch(id, {}).expect(400);
      }));

    it('returns 404 for an unknown ticket', async () => {
      await patch('00000000-0000-7000-8000-000000000000', {
        assigneeId: null,
      }).expect(404);
    });

    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .patch('/api/tickets/00000000-0000-7000-8000-000000000000')
        .send({ assigneeId: null })
        .expect(401);
    });
  });

  describe('GET /api/tickets/:id', () => {
    it('returns the ticket with its thread', async () => {
      const { tickets } = await list({ search: `student-c${domain}` });
      const res = await request(app.getHttpServer())
        .get(`/api/tickets/${tickets[0]!.id}`)
        .set('Cookie', cookie)
        .expect(200);
      const ticket = ticketDetailSchema.parse(res.body);
      expect(ticket).toMatchObject({
        subject: `c ${run}`,
        assignee: { id: agentId },
        messageCount: 1,
      });
      expect(ticket.messages).toEqual([
        expect.objectContaining({
          direction: 'inbound',
          senderType: 'customer',
          fromEmail: `student-c${domain}`,
          textBody: 'Hello',
          attachments: [],
          author: null,
        }),
      ]);
    });

    it('returns 404 for an unknown ticket', async () => {
      await request(app.getHttpServer())
        .get('/api/tickets/00000000-0000-7000-8000-000000000000')
        .set('Cookie', cookie)
        .expect(404);
    });

    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .get('/api/tickets/00000000-0000-7000-8000-000000000000')
        .expect(401);
    });
  });
});

describe('GET /api/tickets/assignees (e2e)', () => {
  let app: INestApplication<App>;
  const sessions = new CreatedSessions();

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication({ bodyParser: false });
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await sessions.deleteAll(app.get(PrismaService));
    await app.close();
  });

  it('returns 401 without a session', async () => {
    await request(app.getHttpServer())
      .get('/api/tickets/assignees')
      .expect(401);
  });

  it('lists active users by name for an agent', async () => {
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
      .get('/api/tickets/assignees')
      .set('Cookie', cookie)
      .expect(200);
    const { assignees } = ticketAssigneesResponseSchema.parse(res.body);
    expect(assignees.map((a) => a.name)).toContain(agent.name);
    const names = assignees.map((a) => a.name);
    expect(names).toEqual(
      [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
});
