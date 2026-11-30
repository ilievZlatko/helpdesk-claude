import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  dashboardStatsSchema,
  type DashboardPeriod,
  type DashboardStats,
} from '@helpdesk/shared';
import { getJson } from '@/lib/api';

/** `GET /api/dashboard/stats` for the last `days` days. */
export function fetchDashboardStats(
  days: DashboardPeriod,
): Promise<DashboardStats> {
  return getJson(`/api/dashboard/stats?days=${days}`, dashboardStatsSchema);
}

/**
 * The dashboard's statistics. While another period loads, the previous one
 * stays on screen (`isPlaceholderData`) instead of a skeleton.
 */
export function useDashboardStats(days: DashboardPeriod) {
  return useQuery({
    queryKey: ['dashboard', 'stats', days],
    queryFn: () => fetchDashboardStats(days),
    placeholderData: keepPreviousData,
  });
}
