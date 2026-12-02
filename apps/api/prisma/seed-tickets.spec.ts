import {
  MessageDirection,
  TICKET_SUBJECT_MAX,
  TicketStatus,
} from '@helpdesk/shared';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  SEED_TICKETS,
  SUPPORT_ADDRESS,
  seedTickets,
  ticketCreateInput,
} from './seed-tickets.js';
import { SEED_USERS } from './seed-users.js';

const now = new Date('2026-11-30T12:00:00.000Z');
const agentIds = new Map(SEED_USERS.map((u, i) => [u.email, `agent_${i}`]));

/** Domains reserved for examples (RFC 2606): mail to them goes nowhere. */
const RESERVED = /@([\w-]+\.)*example\.(com|org|net)$/;

describe('SEED_TICKETS', () => {
  it('has unique keys', () => {
    const keys = SEED_TICKETS.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(SEED_TICKETS.map((t) => [t.key, t] as const))(
    '%s is a plausible thread',
    (_, ticket) => {
      expect(ticket.requester.email).toMatch(RESERVED);
      expect(ticket.messages[0]!.from).toBe('student');
      // Oldest first.
      const hours = ticket.messages.map((m) => m.hoursAgo);
      expect(hours).toEqual([...hours].sort((a, b) => b - a));
      // Resolved and closed tickets have an agent's answer.
      if (ticket.status !== TicketStatus.Open) {
        expect(ticket.messages.some((m) => m.from !== 'student')).toBe(true);
      }
    },
  );
});

describe('ticketCreateInput', () => {
  const thread = SEED_TICKETS.find((t) => t.key === 'video-buffering')!;
  const input = ticketCreateInput(thread, agentIds, now);
  const messages = input.messages!.create as Record<string, unknown>[];

  it('keeps every seeded subject within the limit', () => {
    for (const ticket of SEED_TICKETS) {
      expect(ticket.subject.length).toBeLessThanOrEqual(TICKET_SUBJECT_MAX);
    }
  });

  it('marks who wrote each message', () => {
    expect(messages.map((m) => m['senderType'])).toEqual(
      thread.messages.map((m) => (m.from === 'student' ? 'customer' : 'agent')),
    );
  });

  it('marks the replies as sent', () => {
    expect(messages.map((m) => m['deliveryStatus'])).toEqual(
      thread.messages.map((m) => (m.from === 'student' ? undefined : 'sent')),
    );
  });

  it('dates the ticket by its first and last messages', () => {
    expect(input.createdAt).toEqual(new Date('2026-11-28T08:00:00.000Z'));
    expect(input.updatedAt).toEqual(new Date('2026-11-28T16:00:00.000Z'));
  });

  it('threads the messages like real email', () => {
    const ids = messages.map((m) => m['messageId']);
    expect(new Set(ids).size).toBe(3);
    expect(messages[0]).toMatchObject({ inReplyTo: null, references: [] });
    expect(messages[1]).toMatchObject({
      inReplyTo: ids[0],
      references: [ids[0]],
      subject: `Re: ${thread.subject}`,
    });
    expect(messages[2]).toMatchObject({
      inReplyTo: ids[1],
      references: [ids[0], ids[1]],
    });
  });

  it('sends agent replies from the support address, by the agent', () => {
    expect(messages[0]).toMatchObject({
      direction: MessageDirection.Inbound,
      fromEmail: thread.requester.email,
    });
    expect(messages[0]).not.toHaveProperty('author');
    expect(messages[1]).toMatchObject({
      direction: MessageDirection.Outbound,
      fromEmail: SUPPORT_ADDRESS,
      author: { connect: { id: agentIds.get('liam.chen@example.com') } },
    });
  });

  it('leaves an open ticket unresolved', () => {
    expect(input).not.toHaveProperty('resolvedAt');
    expect(input).not.toHaveProperty('closedAt');
  });

  it('dates resolving and closing by the messages', () => {
    const resolved = SEED_TICKETS.find((t) => t.key === 'certificate-name')!;
    expect(ticketCreateInput(resolved, agentIds, now)).toMatchObject({
      resolvedAt: new Date(now.getTime() - (5 * 24 + 18) * 3_600_000),
    });
    const closed = SEED_TICKETS.find((t) => t.key === 'transfer-course')!;
    const input = ticketCreateInput(closed, agentIds, now);
    expect(input.resolvedAt).toEqual(
      new Date(now.getTime() - 20 * 24 * 3_600_000),
    );
    expect(input.closedAt).toEqual(
      new Date(now.getTime() - 20 * 24 * 3_600_000),
    );
  });

  it('sets the priority, normal unless given', () => {
    expect(input.priority).toBe('normal');
    const sms = SEED_TICKETS.find((t) => t.key === 'two-factor-sms')!;
    expect(ticketCreateInput(sms, agentIds, now).priority).toBe('urgent');
  });

  it('assigns the ticket to the last agent who replied', () => {
    expect(input.assignee).toEqual({
      connect: { id: agentIds.get('liam.chen@example.com') },
    });
  });

  it('assigns a ticket nobody answered only when it names an assignee', () => {
    const doubleCharge = SEED_TICKETS.find((t) => t.key === 'double-charge')!;
    expect(ticketCreateInput(doubleCharge, agentIds, now).assignee).toEqual({
      connect: { id: agentIds.get('priya.nair@example.com') },
    });
    const discount = SEED_TICKETS.find((t) => t.key === 'student-discount')!;
    expect(ticketCreateInput(discount, agentIds, now)).not.toHaveProperty(
      'assignee',
    );
  });

  it('fails when the assignee is missing', () => {
    const doubleCharge = SEED_TICKETS.find((t) => t.key === 'double-charge')!;
    expect(() => ticketCreateInput(doubleCharge, new Map(), now)).toThrow(
      /priya\.nair@example\.com/,
    );
  });

  it('escapes the HTML body', () => {
    const [first] = ticketCreateInput(
      {
        ...thread,
        messages: [{ from: 'student', hoursAgo: 1, text: 'a < b & c\nd\n\ne' }],
      },
      agentIds,
      now,
    ).messages!.create as Record<string, unknown>[];
    expect(first!['htmlBody']).toBe('<p>a &lt; b &amp; c<br>d</p>\n<p>e</p>');
  });

  it('fails when a seeded agent is missing', () => {
    expect(() => ticketCreateInput(thread, new Map(), now)).toThrow(
      /liam\.chen@example\.com/,
    );
  });
});

describe('seedTickets', () => {
  const findUsers = vi.fn();
  const findMessages = vi.fn();
  const create = vi.fn();
  const prisma = {
    user: { findMany: findUsers },
    message: { findMany: findMessages },
    ticket: { create },
  } as unknown as PrismaClient;

  beforeEach(() => {
    vi.resetAllMocks();
    findUsers.mockResolvedValue(
      [...agentIds].map(([email, id]) => ({ email, id })),
    );
  });

  it('creates every ticket on an empty database', async () => {
    findMessages.mockResolvedValue([]);
    const result = await seedTickets(prisma, now);
    expect(result.created).toHaveLength(SEED_TICKETS.length);
    expect(result.existing).toEqual([]);
    expect(create).toHaveBeenCalledTimes(SEED_TICKETS.length);
  });

  it('skips tickets that already exist', async () => {
    const first = ticketCreateInput(SEED_TICKETS[0]!, agentIds, now);
    const firstId = (first.messages!.create as { messageId: string }[])[0]!
      .messageId;
    findMessages.mockResolvedValue([{ messageId: firstId }]);

    const result = await seedTickets(prisma, now);
    expect(result.existing).toEqual([SEED_TICKETS[0]!.subject]);
    expect(create).toHaveBeenCalledTimes(SEED_TICKETS.length - 1);
  });
});
