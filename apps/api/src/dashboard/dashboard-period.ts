import type { DashboardPeriod } from '@helpdesk/shared';

export const DAY_MS = 24 * 60 * 60 * 1000;

/** A dashboard period and the one just before it (half-open ranges). */
export interface DashboardWindow {
  days: DashboardPeriod;
  /** Start of the first UTC day in the period. */
  from: Date;
  /** Now: the period ends here (today is included, so far). */
  to: Date;
  /** Start of the previous period, `days` days before `from`. */
  previousFrom: Date;
}

/** The last `days` UTC calendar days, today included, ending at `now`. */
export function dashboardWindow(
  days: DashboardPeriod,
  now: Date,
): DashboardWindow {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const from = new Date(today - (days - 1) * DAY_MS);
  return {
    days,
    from,
    to: now,
    previousFrom: new Date(from.getTime() - days * DAY_MS),
  };
}

/** YYYY-MM-DD (UTC) for each day of the window, oldest first. */
export function windowDates({ days, from }: DashboardWindow): string[] {
  return Array.from({ length: days }, (_, i) =>
    new Date(from.getTime() + i * DAY_MS).toISOString().slice(0, 10),
  );
}
