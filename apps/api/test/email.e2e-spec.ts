import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TicketStatus, inboundEmailResponseSchema } from '@helpdesk/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { CLASSIFY_TICKET_QUEUE } from './../src/jobs/queues.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Credentials set in vitest.config.e2e.ts.
const WEBHOOK_USER = 'postmark-e2e';
const WEBHOOK_PASSWORD = 'e2e-inbound-webhook-password';
const PATH = '/api/webhooks/email/inbound';

describe('Inbound email webhook (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  /** Every email in this file comes from a sender unique to the run. */
  const run = randomUUID();
  const student = `student-${run}@uni.edu`;

  function email(
    messageId: string,
    {
      from = student,
      subject = 'Cannot log in',
      headers = [] as { Name: string; Value: string }[],
      text = 'Hello, I cannot log in.',
    } = {},
  ) {
    return {
      MessageID: randomUUID(),
      FromFull: { Email: from, Name: 'Alan Turing', MailboxHash: '' },
      Subject: subject,
      Date: 'Mon, 30 Nov 2026 10:00:00 +0000',
      TextBody: text,
      HtmlBody: `<p>${text}</p>`,
      Headers: [{ Name: 'Message-ID', Value: messageId }, ...headers],
      Attachments: [],
    };
  }

  const id = (name: string) => `<${name}-${run}@uni.edu>`;

  /** How many classification jobs pg-boss holds for the ticket. */
  async function classificationJobs(ticketId: string): Promise<number> {
    const [row] = await prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) FROM pgboss.job
      WHERE name = ${CLASSIFY_TICKET_QUEUE} AND data->>'ticketId' = ${ticketId}`;
    return Number(row!.count);
  }

  function post(body: unknown) {
    return request(app.getHttpServer())
      .post(PATH)
      .auth(WEBHOOK_USER, WEBHOOK_PASSWORD)
      .send(body as object);
  }

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication({ bodyParser: false });
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    // Cascades to their messages.
    await prisma.ticket.deleteMany({
      where: { requesterEmail: { endsWith: `${run}@uni.edu` } },
    });
    await app.close();
  });

  it('rejects requests without the webhook credentials', async () => {
    await request(app.getHttpServer())
      .post(PATH)
      .send(email(id('anon')))
      .expect(401);
    await request(app.getHttpServer())
      .post(PATH)
      .auth(WEBHOOK_USER, 'wrong-password')
      .send(email(id('anon')))
      .expect(401);
    expect(
      await prisma.message.count({ where: { messageId: id('anon') } }),
    ).toBe(0);
  });

  it('rejects a malformed payload', async () => {
    await post({ Subject: 'no sender' }).expect(400);
  });

  it('opens a ticket for a new email', async () => {
    const res = await post(email(id('first'))).expect(200);
    const { outcome, ticketId } = inboundEmailResponseSchema.parse(res.body);
    expect(outcome).toBe('created');

    const ticket = await prisma.ticket.findUniqueOrThrow({
      where: { id: ticketId! },
      include: { messages: true },
    });
    expect(ticket).toMatchObject({
      subject: 'Cannot log in',
      status: TicketStatus.Open,
      category: null,
      requesterEmail: student,
      requesterName: 'Alan Turing',
    });
    expect(ticket.messages).toHaveLength(1);
    expect(ticket.messages[0]).toMatchObject({
      direction: 'inbound',
      senderType: 'customer',
      messageId: id('first'),
      fromEmail: student,
      textBody: 'Hello, I cannot log in.',
      sentAt: new Date('2026-11-30T10:00:00.000Z'),
    });
    // Classified in the background: the webhook only queued it.
    expect(await classificationJobs(ticketId!)).toBe(1);
  });

  it('stores a redelivered email once', async () => {
    const body = email(id('dup'));
    const first = inboundEmailResponseSchema.parse(
      (await post(body).expect(200)).body,
    );
    const again = inboundEmailResponseSchema.parse(
      (await post(body).expect(200)).body,
    );
    expect(again).toEqual({ outcome: 'duplicate', ticketId: first.ticketId });
    expect(
      await prisma.message.count({ where: { messageId: id('dup') } }),
    ).toBe(1);
  });

  it('adds a reply to its ticket and reopens it when resolved', async () => {
    const { ticketId } = inboundEmailResponseSchema.parse(
      (await post(email(id('thread')))).body,
    );
    await prisma.ticket.update({
      where: { id: ticketId! },
      data: { status: TicketStatus.Resolved, resolvedAt: new Date() },
    });

    const res = await post(
      email(id('thread-reply'), {
        subject: 'Re: Cannot log in',
        headers: [
          { Name: 'In-Reply-To', Value: id('thread') },
          { Name: 'References', Value: id('thread') },
        ],
      }),
    ).expect(200);
    expect(res.body).toEqual({ outcome: 'appended', ticketId });

    const ticket = await prisma.ticket.findUniqueOrThrow({
      where: { id: ticketId! },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    expect(ticket.status).toBe(TicketStatus.Open);
    expect(ticket.resolvedAt).toBeNull();
    expect(ticket.messages.map((m) => m.messageId)).toEqual([
      id('thread'),
      id('thread-reply'),
    ]);
    // A reply doesn't queue the ticket again.
    expect(await classificationJobs(ticketId!)).toBe(1);
  });

  it("doesn't add a reply from someone else to the ticket", async () => {
    const { ticketId } = inboundEmailResponseSchema.parse(
      (await post(email(id('private')))).body,
    );
    const res = await post(
      email(id('intruder'), {
        from: `intruder-${run}@uni.edu`,
        headers: [{ Name: 'In-Reply-To', Value: id('private') }],
      }),
    ).expect(200);
    const intruder = inboundEmailResponseSchema.parse(res.body);
    expect(intruder.outcome).toBe('created');
    expect(intruder.ticketId).not.toBe(ticketId);
  });

  it('ignores auto-replies', async () => {
    const res = await post(
      email(id('ooo'), {
        subject: 'Out of office',
        headers: [{ Name: 'Auto-Submitted', Value: 'auto-replied' }],
      }),
    ).expect(200);
    expect(res.body).toEqual({ outcome: 'ignored', ticketId: null });
    expect(
      await prisma.message.count({ where: { messageId: id('ooo') } }),
    ).toBe(0);
  });

  it('accepts emails larger than the default 100 KB body limit', async () => {
    const res = await post(
      email(id('large'), { text: 'x'.repeat(300 * 1024) }),
    ).expect(200);
    expect(inboundEmailResponseSchema.parse(res.body).outcome).toBe('created');
  });

  it('keeps the default body limit on other routes', async () => {
    await request(app.getHttpServer())
      .post('/api/users')
      .send({ name: 'x'.repeat(300 * 1024) })
      .expect(413);
  });
});
