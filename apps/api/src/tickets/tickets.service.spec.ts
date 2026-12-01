import {
  ticketListQuerySchema,
  type TicketListQueryInput,
} from '@helpdesk/shared';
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

  it('searches the subject, description and requester, ignoring case', () => {
    const contains = { contains: 'refund', mode: 'insensitive' };
    expect(ticketListWhere(query({ search: 'refund' }), 'u_me')).toEqual({
      OR: [
        { subject: contains },
        { description: contains },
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
    description: 'The login page says my password is wrong.',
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
        fromEmail: 'student@example.com',
        fromName: null,
        subject: 'Cannot log in',
        textBody: 'The login page says my password is wrong.',
        attachments: [
          { name: 'screen.png', contentType: 'image/png', size: 2048 },
        ],
        sentAt: new Date('2026-11-30T09:59:00.000Z'),
        createdAt: new Date('2026-11-30T10:00:00.000Z'),
        author: null,
      },
      {
        id: 'm_2',
        direction: 'outbound',
        fromEmail: 'support@example.com',
        fromName: 'Support',
        subject: 'Re: Cannot log in',
        textBody: 'Try resetting it.',
        attachments: null,
        sentAt: null,
        createdAt: new Date('2026-11-30T12:00:00.000Z'),
        author: { id: 'u_1', name: 'Maya Thompson' },
      },
    ],
  };

  it('returns the ticket with its description and thread', async () => {
    findUnique.mockResolvedValue(row);
    await expect(service.findOne('t_1')).resolves.toEqual({
      id: 't_1',
      subject: 'Cannot log in',
      description: 'The login page says my password is wrong.',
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
          fromEmail: 'student@example.com',
          fromName: null,
          subject: 'Cannot log in',
          textBody: 'The login page says my password is wrong.',
          attachments: [
            { name: 'screen.png', contentType: 'image/png', size: 2048 },
          ],
          author: null,
          sentAt: '2026-11-30T09:59:00.000Z',
        },
        {
          id: 'm_2',
          direction: 'outbound',
          fromEmail: 'support@example.com',
          fromName: 'Support',
          subject: 'Re: Cannot log in',
          textBody: 'Try resetting it.',
          // Stored as null: none.
          attachments: [],
          author: { id: 'u_1', name: 'Maya Thompson' },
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
