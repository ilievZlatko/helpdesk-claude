import {
  SortOrder,
  ticketAssigneesResponseSchema,
  TICKET_PAGE_SIZE_DEFAULT,
  TicketSortField,
  UNCLASSIFIED,
  ticketListItemSchema,
  ticketListQuerySchema,
  ticketListResponseSchema,
} from '../ticket-list.js';

describe('ticketListQuerySchema', () => {
  it('defaults to the first page, newest first', () => {
    expect(ticketListQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: TICKET_PAGE_SIZE_DEFAULT,
      sort: TicketSortField.CreatedAt,
      order: SortOrder.Desc,
    });
  });

  it('parses query-string values', () => {
    expect(
      ticketListQuerySchema.parse({
        page: '3',
        pageSize: '50',
        sort: 'priority',
        order: 'asc',
        status: 'open',
        priority: 'urgent',
        category: UNCLASSIFIED,
        assignee: 'me',
        createdWithin: '7',
        search: '  refund ',
      }),
    ).toEqual({
      page: 3,
      pageSize: 50,
      sort: 'priority',
      order: 'asc',
      status: 'open',
      priority: 'urgent',
      category: 'unclassified',
      assignee: 'me',
      createdWithin: 7,
      search: 'refund',
    });
  });

  it('treats blank filters as absent', () => {
    expect(
      ticketListQuerySchema.parse({
        status: '',
        priority: ' ',
        category: '',
        assignee: '',
        createdWithin: '',
        search: '   ',
      }),
    ).toEqual(ticketListQuerySchema.parse({}));
  });

  it.each([
    ['page 0', { page: '0' }],
    ['a fractional page', { page: '1.5' }],
    ['a page size over the maximum', { pageSize: '101' }],
    ['an unknown sort field', { sort: 'requesterEmail' }],
    ['an unknown order', { order: 'up' }],
    ['an unknown status', { status: 'pending' }],
    ['an unknown priority', { priority: 'critical' }],
    ['an unknown category', { category: 'billing' }],
    ['a search that is too long', { search: 'x'.repeat(201) }],
    ['a createdWithin that is not a preset', { createdWithin: '3' }],
  ])('rejects %s', (_, query) => {
    expect(ticketListQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('ticketListResponseSchema', () => {
  const ticket = {
    id: 't_1',
    subject: 'Cannot log in',
    status: 'open',
    priority: 'high',
    category: null,
    requesterEmail: 'student@example.com',
    requesterName: null,
    assignee: { id: 'u_1', name: 'Maya Thompson' },
    messageCount: 2,
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T11:00:00.000Z',
  };

  it('accepts a page of tickets', () => {
    expect(
      ticketListResponseSchema.parse({
        tickets: [ticket, { ...ticket, id: 't_2', assignee: null }],
        total: 42,
        page: 1,
        pageSize: 20,
      }).tickets,
    ).toHaveLength(2);
  });

  it('rejects an unknown priority', () => {
    expect(
      ticketListItemSchema.safeParse({ ...ticket, priority: 'critical' })
        .success,
    ).toBe(false);
  });
});

describe('ticketAssigneesResponseSchema', () => {
  it('accepts a list of people', () => {
    expect(
      ticketAssigneesResponseSchema.parse({
        assignees: [{ id: 'u_1', name: 'Maya Thompson' }],
      }).assignees,
    ).toHaveLength(1);
  });
});
