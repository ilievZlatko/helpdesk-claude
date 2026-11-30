import { dashboardStatsSchema } from '@helpdesk/shared';
import type { PrismaService } from '../prisma/prisma.service.js';
import { DashboardService } from './dashboard.service.js';

const now = new Date('2026-11-30T12:00:00.000Z');

/**
 * A Prisma stub: `groupBy` and `$queryRaw` answer in call order (the order
 * `stats` issues them), the rest from fixed values.
 */
function prismaStub() {
  const groupBy = vi
    .fn()
    // Open backlog by priority.
    .mockResolvedValueOnce([
      { priority: 'urgent', _count: { _all: 1 } },
      { priority: 'normal', _count: { _all: 4 } },
    ])
    // Categories created in the period.
    .mockResolvedValueOnce([
      { category: 'refund_request', _count: { _all: 2 } },
      { category: null, _count: { _all: 3 } },
    ])
    // Open per assignee.
    .mockResolvedValueOnce([{ assigneeId: 'u_liam', _count: { _all: 3 } }])
    // Resolved per assignee in the period.
    .mockResolvedValueOnce([
      { assigneeId: 'u_maya', _count: { _all: 5 } },
      { assigneeId: 'u_admin', _count: { _all: 1 } },
    ]);
  const queryRaw = vi
    .fn()
    // First response, resolution medians.
    .mockResolvedValueOnce([{ current: 95.4, previous: null }])
    .mockResolvedValueOnce([{ current: null, previous: 600 }])
    // Created per day, resolved per day.
    .mockResolvedValueOnce([{ date: '2026-11-29', count: 2 }])
    .mockResolvedValueOnce([{ date: '2026-11-30', count: 1 }]);
  const count = vi
    .fn()
    .mockResolvedValueOnce(7) // created in the period
    .mockResolvedValueOnce(4) // created in the previous one
    .mockResolvedValueOnce(2); // unassigned
  return {
    ticket: {
      groupBy,
      count,
      findFirst: vi
        .fn()
        .mockResolvedValue({ createdAt: new Date('2026-11-29T08:00:00Z') }),
      findMany: vi.fn().mockResolvedValue([
        {
          id: 't_1',
          subject: '2FA code not arriving',
          priority: 'urgent',
          requesterName: null,
          requesterEmail: 'student@example.net',
          createdAt: new Date('2026-11-30T08:00:00Z'),
          assignee: null,
        },
      ]),
    },
    user: {
      findMany: vi.fn().mockResolvedValue([
        { id: 'u_admin', name: 'Helpdesk Admin', role: 'admin' },
        { id: 'u_other', name: 'Other Admin', role: 'admin' },
        { id: 'u_sofia', name: 'Sofia Ramirez', role: 'agent' },
        { id: 'u_maya', name: 'Maya Thompson', role: 'agent' },
        { id: 'u_liam', name: 'Liam Chen', role: 'agent' },
      ]),
    },
    $queryRaw: queryRaw,
  };
}

describe('DashboardService.stats', () => {
  it('assembles the period and current figures', async () => {
    const service = new DashboardService(
      prismaStub() as unknown as PrismaService,
    );
    const stats = await service.stats(7, now);

    expect(dashboardStatsSchema.parse(stats)).toEqual(stats);
    expect(stats.period).toEqual({
      days: 7,
      from: '2026-11-24T00:00:00.000Z',
      to: '2026-11-30T12:00:00.000Z',
    });
    expect(stats.open).toEqual({ total: 5, urgent: 1, high: 0 });
    expect(stats.newTickets).toEqual({ count: 7, previousCount: 4 });
    expect(stats.unassigned).toEqual({
      count: 2,
      oldestCreatedAt: '2026-11-29T08:00:00.000Z',
    });
    expect(stats.firstResponse).toEqual({ minutes: 95, previousMinutes: null });
    expect(stats.resolution).toEqual({ minutes: null, previousMinutes: 600 });
  });

  it('fills every day, priority and category, with zeros where empty', async () => {
    const stats = await new DashboardService(
      prismaStub() as unknown as PrismaService,
    ).stats(7, now);

    expect(stats.volume).toHaveLength(7);
    expect(stats.volume.slice(-2)).toEqual([
      { date: '2026-11-29', created: 2, resolved: 0 },
      { date: '2026-11-30', created: 0, resolved: 1 },
    ]);
    expect(stats.backlogByPriority).toEqual([
      { priority: 'low', count: 0 },
      { priority: 'normal', count: 4 },
      { priority: 'high', count: 0 },
      { priority: 'urgent', count: 1 },
    ]);
    expect(stats.categories).toEqual([
      { category: 'general_question', count: 0 },
      { category: 'technical_question', count: 0 },
      { category: 'refund_request', count: 2 },
      { category: 'unclassified', count: 3 },
    ]);
    expect(stats.needsAttention[0]).toMatchObject({
      id: 't_1',
      createdAt: '2026-11-30T08:00:00.000Z',
    });
  });

  it('lists every agent, and admins only with tickets, busiest first', async () => {
    const stats = await new DashboardService(
      prismaStub() as unknown as PrismaService,
    ).stats(7, now);

    expect(stats.agents).toEqual([
      { id: 'u_liam', name: 'Liam Chen', open: 3, resolved: 0 },
      { id: 'u_maya', name: 'Maya Thompson', open: 0, resolved: 5 },
      { id: 'u_admin', name: 'Helpdesk Admin', open: 0, resolved: 1 },
      { id: 'u_sofia', name: 'Sofia Ramirez', open: 0, resolved: 0 },
    ]);
  });
});
