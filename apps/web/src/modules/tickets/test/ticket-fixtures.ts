import type { TicketDetail } from '@helpdesk/shared';

/** An open, unclassified, unassigned ticket with no messages. */
export const detailFixture: TicketDetail = {
  id: 't_1',
  subject: 'Charged twice',
  status: 'open',
  priority: 'normal',
  category: null,
  requesterEmail: 'marcus@example.net',
  requesterName: null,
  assignee: null,
  messageCount: 0,
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-11-30T10:00:00.000Z',
  resolvedAt: null,
  closedAt: null,
  messages: [],
};
