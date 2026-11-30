import { useCallback } from 'react';
import {
  DASHBOARD_PERIOD_DEFAULT,
  DASHBOARD_PERIODS,
  type DashboardPeriod,
} from '@helpdesk/shared';
import { useSearchParams } from 'react-router';

/** The period in a `?days=` value; anything unknown means the default. */
export function parseDashboardPeriod(value: string | null): DashboardPeriod {
  const days = Number(value);
  return (DASHBOARD_PERIODS as readonly number[]).includes(days)
    ? (days as DashboardPeriod)
    : DASHBOARD_PERIOD_DEFAULT;
}

/** The dashboard's period, kept in the URL (`?days=7`) so a view can be shared. */
export function useDashboardPeriod(): [
  DashboardPeriod,
  (days: DashboardPeriod) => void,
] {
  const [searchParams, setSearchParams] = useSearchParams();
  const days = parseDashboardPeriod(searchParams.get('days'));
  const setDays = useCallback(
    (next: DashboardPeriod) =>
      setSearchParams(
        next === DASHBOARD_PERIOD_DEFAULT ? {} : { days: String(next) },
      ),
    [setSearchParams],
  );
  return [days, setDays];
}
