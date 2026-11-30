import {
  DASHBOARD_PERIOD_DEFAULT,
  dashboardQuerySchema,
  dashboardStatsSchema,
} from '../dashboard.js';

describe('dashboardQuerySchema', () => {
  it('defaults to 30 days', () => {
    expect(dashboardQuerySchema.parse({})).toEqual({
      days: DASHBOARD_PERIOD_DEFAULT,
    });
  });

  it('accepts the presets from the query string', () => {
    expect(dashboardQuerySchema.parse({ days: '7' })).toEqual({ days: 7 });
    expect(dashboardQuerySchema.parse({ days: '90' })).toEqual({ days: 90 });
  });

  it.each(['0', '14', 'x', '-7'])('rejects days=%s', (days) => {
    expect(dashboardQuerySchema.safeParse({ days }).success).toBe(false);
  });
});

describe('dashboardStatsSchema', () => {
  const stats = {
    period: {
      days: 7,
      from: '2026-11-23T12:00:00.000Z',
      to: '2026-11-30T12:00:00.000Z',
    },
    open: { total: 16, urgent: 1, high: 6 },
    newTickets: { count: 20, previousCount: 15 },
    unassigned: { count: 9, oldestCreatedAt: '2026-11-26T09:00:00.000Z' },
    firstResponse: { minutes: 95, previousMinutes: null },
    resolution: { minutes: null, previousMinutes: null },
    volume: [{ date: '2026-11-23', created: 3, resolved: 1 }],
    backlogByPriority: [{ priority: 'urgent', count: 1 }],
    categories: [{ category: 'unclassified', count: 3 }],
    agents: [{ id: 'u_1', name: 'Maya Thompson', open: 2, resolved: 4 }],
    needsAttention: [
      {
        id: 't_1',
        subject: '2FA code not arriving',
        priority: 'urgent',
        requesterName: null,
        requesterEmail: 'student@example.net',
        createdAt: '2026-11-30T08:00:00.000Z',
        assignee: null,
      },
    ],
  };

  it('accepts the stats', () => {
    expect(dashboardStatsSchema.parse(stats)).toEqual(stats);
  });

  it('rejects a malformed day', () => {
    expect(
      dashboardStatsSchema.safeParse({
        ...stats,
        volume: [{ date: '23/11/2026', created: 1, resolved: 0 }],
      }).success,
    ).toBe(false);
  });
});
