import { DashboardController } from './dashboard.controller.js';
import type { DashboardService } from './dashboard.service.js';

describe('DashboardController', () => {
  it('returns the stats for the requested period', async () => {
    const stats = {
      period: {
        days: 7,
        from: '2026-11-24T00:00:00.000Z',
        to: '2026-11-30T12:00:00.000Z',
      },
      open: { total: 0, urgent: 0, high: 0 },
      newTickets: { count: 0, previousCount: 0 },
      unassigned: { count: 0, oldestCreatedAt: null },
      firstResponse: { minutes: null, previousMinutes: null },
      resolution: { minutes: null, previousMinutes: null },
      volume: [],
      backlogByPriority: [],
      categories: [],
      agents: [],
      needsAttention: [],
    };
    const get = vi.fn().mockResolvedValue(stats);
    const controller = new DashboardController({
      stats: get,
    } as unknown as DashboardService);

    await expect(controller.stats({ days: 7 })).resolves.toEqual(stats);
    expect(get).toHaveBeenCalledWith(7);
  });
});
