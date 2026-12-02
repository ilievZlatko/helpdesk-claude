import {
  ticketListQuerySchema,
  type TicketListQueryInput,
} from '@helpdesk/shared';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  TicketsService,
  ticketListOrderBy,
  ticketListWhere,
} from './tickets.service.js';

const query = (input: TicketListQueryInput = {}) =>
  ticketListQuerySchema.parse(input);

describe('ticketListWhere', () => {
  it('matches everything without filters', () => {
    expect(ticketListWhere(query(), 'u_me')).toEqual({});
  });

  it('filters by status, priority and category', () => {
    expect(
      ticketListWhere(
        query({
          status: 'open',
          priority: 'urgent',
          category: 'refund_request',
        }),
        'u_me',
      ),
    ).toEqual({
      status: 'open',
      priority: 'urgent',
      category: 'refund_request',
    });
  });

  it('matches unclassified tickets', () => {
    expect(
      ticketListWhere(query({ category: 'unclassified' }), 'u_me'),
    ).toEqual({ category: null });
  });

  it.each([
    ['me', 'u_me'],
    ['unassigned', null],
    ['u_liam', 'u_liam'],
  ])('filters assignee=%s', (assignee, assigneeId) => {
    expect(ticketListWhere(query({ assignee }), 'u_me')).toEqual({
      assigneeId,
    });
  });

  it('keeps tickets created within the last N days', () => {
    const now = new Date('2026-11-30T12:00:00.000Z');
    expect(ticketListWhere(query({ createdWithin: 7 }), 'u_me', now)).toEqual({
      createdAt: { gte: new Date('2026-11-23T12:00:00.000Z') },
    });
  });

  it('searches the subject and requester, ignoring case', () => {
    const contains = { contains: 'refund', mode: 'insensitive' };
    expect(ticketListWhere(query({ search: 'refund' }), 'u_me')).toEqual({
      OR: [
        { subject: contains },
        { requesterEmail: contains },
        { requesterName: contains },
      ],
    });
  });
});

describe('ticketListOrderBy', () => {
  it('sorts newest first by default', () => {
    expect(ticketListOrderBy(query())).toEqual([
      { createdAt: 'desc' },
      { id: 'desc' },
    ]);
  });

  it('breaks ties by creation date, newest first', () => {
    expect(
      ticketListOrderBy(query({ sort: 'priority', order: 'desc' })),
    ).toEqual([{ priority: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]);
  });
});

describe('ticketListOrderBy by column', () => {
  it.each([
    ['subject', { subject: 'asc' }],
    ['status', { status: 'asc' }],
    ['category', { category: { sort: 'asc', nulls: 'last' } }],
    ['assignee', { assignee: { name: 'asc' } }],
    ['updatedAt', { updatedAt: 'asc' }],
  ] as const)('sorts by %s', (sort, first) => {
    expect(ticketListOrderBy(query({ sort, order: 'asc' }))[0]).toEqual(first);
  });
});

describe('TicketsService.assignees', () => {
  it('lists active users by name', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 'u_1', name: 'Maya' }]);
    const service = new TicketsService({
      user: { findMany },
    } as unknown as PrismaService);
    const now = new Date('2026-11-30T12:00:00.000Z');

    await expect(service.assignees(now)).resolves.toEqual([
      { id: 'u_1', name: 'Maya' },
    ]);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        deletedAt: null,
        OR: [{ banned: null }, { banned: false }, { banExpires: { lte: now } }],
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  });
});

describe('TicketsService.list', () => {
  const count = vi.fn();
  const findMany = vi.fn();
  const service = new TicketsService({
    ticket: { count, findMany },
    $transaction: (operations: Promise<unknown>[]) => Promise.all(operations),
  } as unknown as PrismaService);

  it('returns one page and the total', async () => {
    count.mockResolvedValue(45);
    findMany.mockResolvedValue([
      {
        id: 't_1',
        subject: 'Cannot log in',
        status: 'open',
        priority: 'high',
        category: null,
        requesterEmail: 'student@example.com',
        requesterName: 'Alan Turing',
        createdAt: new Date('2026-11-30T10:00:00.000Z'),
        updatedAt: new Date('2026-11-30T11:00:00.000Z'),
        assignee: { id: 'u_1', name: 'Maya Thompson' },
        _count: { messages: 3 },
      },
    ]);

    await expect(
      service.list(query({ page: 3, pageSize: 20, status: 'open' }), 'u_me'),
    ).resolves.toEqual({
      tickets: [
        {
          id: 't_1',
          subject: 'Cannot log in',
          status: 'open',
          priority: 'high',
          category: null,
          requesterEmail: 'student@example.com',
          requesterName: 'Alan Turing',
          assignee: { id: 'u_1', name: 'Maya Thompson' },
          messageCount: 3,
          createdAt: '2026-11-30T10:00:00.000Z',
          updatedAt: '2026-11-30T11:00:00.000Z',
        },
      ],
      total: 45,
      page: 3,
      pageSize: 20,
    });
    expect(count).toHaveBeenCalledWith({ where: { status: 'open' } });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'open' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 40,
        take: 20,
      }),
    );
  });
});

describe('TicketsService.findOne', () => {
  const findUnique = vi.fn();
  const service = new TicketsService({
    ticket: { findUnique },
  } as unknown as PrismaService);

  const row = {
    id: 't_1',
    subject: 'Cannot log in',
    status: 'resolved',
    priority: 'normal',
    category: 'technical_question',
    requesterEmail: 'student@example.com',
    requesterName: null,
    createdAt: new Date('2026-11-30T10:00:00.000Z'),
    updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    resolvedAt: new Date('2026-11-30T12:00:00.000Z'),
    closedAt: null,
    assignee: null,
    _count: { messages: 2 },
    messages: [
      {
        id: 'm_1',
        direction: 'inbound',
        senderType: 'customer',
        fromEmail: 'student@example.com',
        fromName: null,
        subject: 'Cannot log in',
        textBody: 'The login page says my password is wrong.',
        attachments: [
          { name: 'screen.png', contentType: 'image/png', size: 2048 },
        ],
        deliveryStatus: null,
        sentAt: new Date('2026-11-30T09:59:00.000Z'),
        createdAt: new Date('2026-11-30T10:00:00.000Z'),
        author: null,
      },
      {
        id: 'm_2',
        direction: 'outbound',
        senderType: 'agent',
        fromEmail: 'support@example.com',
        fromName: 'Support',
        subject: 'Re: Cannot log in',
        textBody: 'Try resetting it.',
        attachments: null,
        deliveryStatus: 'sent',
        sentAt: null,
        createdAt: new Date('2026-11-30T12:00:00.000Z'),
        author: { id: 'u_1', name: 'Maya Thompson' },
      },
    ],
  };

  it('returns the ticket with its thread', async () => {
    findUnique.mockResolvedValue(row);
    await expect(service.findOne('t_1')).resolves.toEqual({
      id: 't_1',
      subject: 'Cannot log in',
      status: 'resolved',
      priority: 'normal',
      category: 'technical_question',
      requesterEmail: 'student@example.com',
      requesterName: null,
      assignee: null,
      messageCount: 2,
      createdAt: '2026-11-30T10:00:00.000Z',
      updatedAt: '2026-11-30T12:00:00.000Z',
      resolvedAt: '2026-11-30T12:00:00.000Z',
      closedAt: null,
      messages: [
        {
          id: 'm_1',
          direction: 'inbound',
          senderType: 'customer',
          fromEmail: 'student@example.com',
          fromName: null,
          subject: 'Cannot log in',
          textBody: 'The login page says my password is wrong.',
          attachments: [
            { name: 'screen.png', contentType: 'image/png', size: 2048 },
          ],
          author: null,
          deliveryStatus: null,
          sentAt: '2026-11-30T09:59:00.000Z',
        },
        {
          id: 'm_2',
          direction: 'outbound',
          senderType: 'agent',
          fromEmail: 'support@example.com',
          fromName: 'Support',
          subject: 'Re: Cannot log in',
          textBody: 'Try resetting it.',
          // Stored as null: none.
          attachments: [],
          author: { id: 'u_1', name: 'Maya Thompson' },
          deliveryStatus: 'sent',
          // No Date header: when it arrived.
          sentAt: '2026-11-30T12:00:00.000Z',
        },
      ],
    });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 't_1' } }),
    );
  });

  it('returns null for an unknown ticket', async () => {
    findUnique.mockResolvedValue(null);
    await expect(service.findOne('nope')).resolves.toBeNull();
  });
});

describe('TicketsService.update', () => {
  const tx = {
    ticket: { findUnique: vi.fn(), update: vi.fn() },
    user: { findFirst: vi.fn() },
  };
  const service = new TicketsService({
    $transaction: (fn: (client: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  const now = new Date('2026-11-30T12:00:00.000Z');

  beforeEach(() => vi.clearAllMocks());

  const row = {
    id: 't_1',
    subject: 'Cannot log in',
    status: 'open',
    priority: 'normal',
    category: null,
    requesterEmail: 'student@example.com',
    requesterName: null,
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
    closedAt: null,
    assignee: { id: 'u_1', name: 'Maya Thompson' },
    _count: { messages: 0 },
    messages: [],
  };

  /** The ticket currently has `status`; the update answers with `row`. */
  function given(status: string) {
    tx.ticket.findUnique.mockResolvedValue({ status });
    tx.ticket.update.mockResolvedValue(row);
  }

  /** The `data` the ticket was updated with. */
  const updatedWith = () => tx.ticket.update.mock.calls[0]![0].data;

  it('assigns the ticket to an active user', async () => {
    given('open');
    tx.user.findFirst.mockResolvedValue({ id: 'u_1' });

    const ticket = await service.update('t_1', { assigneeId: 'u_1' }, now);
    expect(ticket.assignee).toEqual({ id: 'u_1', name: 'Maya Thompson' });
    expect(tx.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'u_1',
        deletedAt: null,
        OR: [{ banned: null }, { banned: false }, { banExpires: { lte: now } }],
      },
      select: { id: true },
    });
    expect(tx.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 't_1' },
        data: { assigneeId: 'u_1' },
      }),
    );
  });

  it('unassigns without looking up a user', async () => {
    given('open');
    await service.update('t_1', { assigneeId: null }, now);
    expect(tx.user.findFirst).not.toHaveBeenCalled();
    expect(updatedWith()).toEqual({ assigneeId: null });
  });

  it('refuses a user who cannot be assigned', async () => {
    given('open');
    tx.user.findFirst.mockResolvedValue(null);
    await expect(
      service.update('t_1', { assigneeId: 'u_gone' }, now),
    ).rejects.toThrow(BadRequestException);
    expect(tx.ticket.update).not.toHaveBeenCalled();
  });

  it('sets the category', async () => {
    given('open');
    await service.update('t_1', { category: 'refund_request' }, now);
    expect(updatedWith()).toEqual({ category: 'refund_request' });
  });

  it.each([
    ['open', 'resolved', { status: 'resolved', resolvedAt: now }],
    ['open', 'closed', { status: 'closed', closedAt: now }],
    ['resolved', 'open', { status: 'open', resolvedAt: null }],
    ['resolved', 'closed', { status: 'closed', closedAt: now }],
  ] as const)('moves a ticket from %s to %s', async (from, to, data) => {
    given(from);
    await service.update('t_1', { status: to }, now);
    expect(updatedWith()).toEqual(data);
  });

  it('leaves the status alone when it is unchanged', async () => {
    given('closed');
    await service.update(
      't_1',
      { status: 'closed', category: 'refund_request' },
      now,
    );
    expect(updatedWith()).toEqual({ category: 'refund_request' });
  });

  it.each([
    ['closed', 'open'],
    ['closed', 'resolved'],
  ] as const)('refuses to move a ticket from %s to %s', async (from, to) => {
    given(from);
    await expect(service.update('t_1', { status: to }, now)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.ticket.update).not.toHaveBeenCalled();
  });

  it('throws NotFoundException for an unknown ticket', async () => {
    tx.ticket.findUnique.mockResolvedValue(null);
    await expect(
      service.update('nope', { status: 'resolved' }, now),
    ).rejects.toThrow(NotFoundException);
    expect(tx.ticket.update).not.toHaveBeenCalled();
  });
});
