import {
  TICKET_REPLY_MAX,
  canChangeStatus,
  ticketReplyPolishResponseSchema,
  ticketReplySchema,
  ticketDetailSchema,
  ticketIdSchema,
  ticketUpdateSchema,
  truncateText,
} from '../ticket-detail.js';

describe('truncateText', () => {
  it('keeps text that fits, trimmed', () => {
    expect(truncateText('  Hello  ', 5)).toBe('Hello');
  });

  it('cuts longer text to the limit, ending in an ellipsis', () => {
    const cut = truncateText('abcdefghij', 5);
    expect(cut).toBe('abcd…');
    expect(cut).toHaveLength(5);
  });

  it('drops the space before the ellipsis', () => {
    expect(truncateText('abc defgh', 5)).toBe('abc…');
  });
});

describe('ticketIdSchema', () => {
  it('accepts an id and rejects a blank or oversized one', () => {
    expect(ticketIdSchema.parse(' t_1 ')).toBe('t_1');
    expect(ticketIdSchema.safeParse(' ').success).toBe(false);
    expect(ticketIdSchema.safeParse('x'.repeat(101)).success).toBe(false);
  });
});

describe('ticketDetailSchema', () => {
  const detail = {
    id: 't_1',
    subject: 'Charged twice',
    status: 'resolved',
    priority: 'high',
    category: null,
    requesterEmail: 'marcus@example.net',
    requesterName: null,
    assignee: { id: 'u_1', name: 'Priya Nair' },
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
        fromEmail: 'marcus@example.net',
        fromName: null,
        subject: 'Charged twice',
        textBody: 'I was charged twice this month.',
        attachments: [
          { name: 'receipt.pdf', contentType: 'application/pdf', size: 120 },
        ],
        author: null,
        deliveryStatus: null,
        sentAt: '2026-11-30T10:00:00.000Z',
      },
      {
        id: 'm_2',
        direction: 'outbound',
        senderType: 'agent',
        fromEmail: 'support@example.com',
        fromName: 'Support',
        subject: 'Re: Charged twice',
        textBody: null,
        attachments: [],
        author: { id: 'u_1', name: 'Priya Nair' },
        deliveryStatus: 'sent',
        sentAt: '2026-11-30T12:00:00.000Z',
      },
    ],
  };

  it('accepts a ticket with its thread', () => {
    expect(ticketDetailSchema.parse(detail)).toEqual(detail);
  });

  it('rejects an unknown sender type', () => {
    const messages = [{ ...detail.messages[0], senderType: 'robot' }];
    expect(ticketDetailSchema.safeParse({ ...detail, messages }).success).toBe(
      false,
    );
  });

  it('rejects an unknown message direction', () => {
    const messages = [{ ...detail.messages[0], direction: 'sideways' }];
    expect(ticketDetailSchema.safeParse({ ...detail, messages }).success).toBe(
      false,
    );
  });
});

describe('ticketUpdateSchema', () => {
  it('takes any of the fields', () => {
    expect(ticketUpdateSchema.parse({ assigneeId: ' u_1 ' })).toEqual({
      assigneeId: 'u_1',
    });
    expect(ticketUpdateSchema.parse({ assigneeId: null })).toEqual({
      assigneeId: null,
    });
    expect(
      ticketUpdateSchema.parse({
        status: 'resolved',
        category: 'refund_request',
      }),
    ).toEqual({ status: 'resolved', category: 'refund_request' });
  });

  it.each([
    {},
    { assigneeId: '' },
    { assigneeId: 5 },
    { status: 'pending' },
    { category: null },
    { category: 'unclassified' },
  ])('rejects %o', (body) => {
    expect(ticketUpdateSchema.safeParse(body).success).toBe(false);
  });
});

describe('canChangeStatus', () => {
  it.each([
    ['open', 'resolved', true],
    ['open', 'closed', true],
    ['resolved', 'open', true],
    ['resolved', 'closed', true],
    ['closed', 'open', false],
    ['closed', 'resolved', false],
    ['open', 'open', false],
  ] as const)('%s → %s: %s', (from, to, allowed) => {
    expect(canChangeStatus(from, to)).toBe(allowed);
  });
});

describe('ticketReplySchema', () => {
  it('trims the reply', () => {
    expect(ticketReplySchema.parse({ body: '  Thanks!\n' })).toEqual({
      body: 'Thanks!',
    });
  });

  it.each([
    [{ body: '   ' }, 'Write a reply first.'],
    [{ body: 'x'.repeat(TICKET_REPLY_MAX + 1) }, 'Keep the reply under'],
  ])('rejects %#', (input, message) => {
    const result = ticketReplySchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain(message);
  });

  it('rejects a missing body', () => {
    expect(ticketReplySchema.safeParse({}).success).toBe(false);
  });
});

describe('ticketReplyPolishResponseSchema', () => {
  it('accepts an improved draft', () => {
    expect(ticketReplyPolishResponseSchema.parse({ body: 'Hi!' })).toEqual({
      body: 'Hi!',
    });
  });

  it.each([{ body: '' }, { body: 'x'.repeat(TICKET_REPLY_MAX + 1) }])(
    'rejects an empty or too long draft %#',
    (input) => {
      expect(ticketReplyPolishResponseSchema.safeParse(input).success).toBe(
        false,
      );
    },
  );
});
