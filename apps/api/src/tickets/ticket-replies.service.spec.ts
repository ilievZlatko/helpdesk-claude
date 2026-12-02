import { ConflictException, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  TicketRepliesService,
  replySubject,
} from './ticket-replies.service.js';

describe('replySubject', () => {
  it.each([
    ['Cannot log in', 'Re: Cannot log in'],
    ['Re: Cannot log in', 'Re: Cannot log in'],
    ['RE: Cannot log in ', 'RE: Cannot log in'],
  ])('%s → %s', (subject, expected) => {
    expect(replySubject(subject)).toBe(expected);
  });
});

describe('TicketRepliesService', () => {
  const now = new Date('2026-12-02T09:00:00.000Z');
  const tx = {
    ticket: { findUnique: vi.fn(), update: vi.fn() },
    message: { findFirst: vi.fn(), create: vi.fn() },
  };
  const prisma = {
    $transaction: (fn: (client: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;

  function service(env: Partial<Env> = {}) {
    const values: Partial<Env> = {
      SUPPORT_EMAIL: 'support@acme.edu',
      SUPPORT_NAME: 'Acme Support',
      ...env,
    };
    const config = {
      get: (key: keyof Env) => values[key],
    } as unknown as ConfigService<Env, true>;
    return new TicketRepliesService(prisma, config);
  }

  const ticket = {
    subject: 'Cannot log in',
    status: 'open',
    assigneeId: null,
    requesterEmail: 'alan@uni.edu',
    requesterName: 'Alan Turing',
  };

  const row = {
    id: 't_1',
    subject: 'Cannot log in',
    status: 'open',
    priority: 'normal',
    category: null,
    requesterEmail: 'alan@uni.edu',
    requesterName: 'Alan Turing',
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
    closedAt: null,
    assignee: { id: 'u_me', name: 'Maya Thompson' },
    _count: { messages: 2 },
    messages: [],
  };

  /** The thread's first and latest messages. */
  function thread(
    first: { subject: string } | null,
    last: { messageId: string | null; references: string[] } | null,
  ) {
    tx.message.findFirst
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(last);
  }

  /** The message the reply was stored as. */
  const stored = () => tx.message.create.mock.calls[0]![0].data;

  beforeEach(() => {
    vi.clearAllMocks();
    tx.ticket.findUnique.mockResolvedValue(ticket);
    tx.ticket.update.mockResolvedValue(row);
  });

  it('stores the reply as a pending email that answers the thread', async () => {
    thread(
      { subject: 'Cannot log in to my account at all' },
      { messageId: '<b@acme.edu>', references: ['<a@uni.edu>'] },
    );

    const detail = await service().reply('t_1', 'Try a reset.', 'u_me', now);

    expect(detail.id).toBe('t_1');
    const message = stored();
    expect(message).toMatchObject({
      ticketId: 't_1',
      direction: 'outbound',
      senderType: 'agent',
      inReplyTo: '<b@acme.edu>',
      references: ['<a@uni.edu>', '<b@acme.edu>'],
      fromEmail: 'support@acme.edu',
      fromName: 'Acme Support',
      // The first email's full subject, not the ticket's.
      subject: 'Re: Cannot log in to my account at all',
      textBody: 'Try a reset.',
      htmlBody: '<p>Try a reset.</p>',
      attachments: [],
      authorId: 'u_me',
      deliveryStatus: 'pending',
      createdAt: now,
    });
    expect(message.messageId).toMatch(/^<[0-9a-f-]{36}@acme\.edu>$/);
    expect(message.headers).toEqual([
      { name: 'From', value: 'Acme Support <support@acme.edu>' },
      { name: 'To', value: 'Alan Turing <alan@uni.edu>' },
      { name: 'Subject', value: 'Re: Cannot log in to my account at all' },
      { name: 'Message-ID', value: message.messageId },
      { name: 'In-Reply-To', value: '<b@acme.edu>' },
      { name: 'References', value: '<a@uni.edu> <b@acme.edu>' },
    ]);
  });

  it('assigns an unassigned ticket to the agent who replied', async () => {
    thread(null, null);
    await service().reply('t_1', 'Hello', 'u_me', now);
    expect(tx.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 't_1' },
        data: { updatedAt: now, assigneeId: 'u_me' },
      }),
    );
  });

  it("keeps the ticket's assignee", async () => {
    tx.ticket.findUnique.mockResolvedValue({ ...ticket, assigneeId: 'u_liam' });
    thread(null, null);
    await service().reply('t_1', 'Hello', 'u_me', now);
    expect(tx.ticket.update.mock.calls[0]![0].data).toEqual({ updatedAt: now });
  });

  it('starts a thread when there is nothing to answer', async () => {
    thread(null, null);
    await service().reply('t_1', 'Hello', 'u_me', now);
    expect(stored()).toMatchObject({
      inReplyTo: null,
      references: [],
      subject: 'Re: Cannot log in',
    });
    expect(stored().headers.map((h: { name: string }) => h.name)).toEqual([
      'From',
      'To',
      'Subject',
      'Message-ID',
    ]);
  });

  it('quotes display names that need it, and falls back to the dev address', async () => {
    tx.ticket.findUnique.mockResolvedValue({
      ...ticket,
      requesterName: 'Turing, Alan "AT"',
    });
    thread(null, null);
    await service({ SUPPORT_EMAIL: undefined }).reply('t_1', 'Hi', 'u_me', now);
    expect(stored().fromEmail).toBe('support@example.com');
    expect(stored().headers[1]).toEqual({
      name: 'To',
      value: '"Turing, Alan \\"AT\\"" <alan@uni.edu>',
    });
  });

  it('refuses a closed ticket', async () => {
    tx.ticket.findUnique.mockResolvedValue({ ...ticket, status: 'closed' });
    await expect(service().reply('t_1', 'Hi', 'u_me', now)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.message.create).not.toHaveBeenCalled();
  });

  it('throws NotFoundException for an unknown ticket', async () => {
    tx.ticket.findUnique.mockResolvedValue(null);
    await expect(service().reply('nope', 'Hi', 'u_me', now)).rejects.toThrow(
      NotFoundException,
    );
  });
});
