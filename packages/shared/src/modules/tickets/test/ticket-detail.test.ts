import {
  ticketDetailSchema,
  ticketIdSchema,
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
    description: 'I was charged twice this month.',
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
        fromEmail: 'marcus@example.net',
        fromName: null,
        subject: 'Charged twice',
        textBody: 'I was charged twice this month.',
        attachments: [
          { name: 'receipt.pdf', contentType: 'application/pdf', size: 120 },
        ],
        author: null,
        sentAt: '2026-11-30T10:00:00.000Z',
      },
      {
        id: 'm_2',
        direction: 'outbound',
        fromEmail: 'support@example.com',
        fromName: 'Support',
        subject: 'Re: Charged twice',
        textBody: null,
        attachments: [],
        author: { id: 'u_1', name: 'Priya Nair' },
        sentAt: '2026-11-30T12:00:00.000Z',
      },
    ],
  };

  it('accepts a ticket with its thread', () => {
    expect(ticketDetailSchema.parse(detail)).toEqual(detail);
  });

  it('requires a description', () => {
    const { description: _, ...rest } = detail;
    expect(ticketDetailSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects an unknown message direction', () => {
    const messages = [{ ...detail.messages[0], direction: 'sideways' }];
    expect(ticketDetailSchema.safeParse({ ...detail, messages }).success).toBe(
      false,
    );
  });
});
