const count = new Intl.NumberFormat('en');
const dayFormat = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const longDayFormat = new Intl.DateTimeFormat('en', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatCount(value: number): string {
  return count.format(value);
}

/**
 * A duration in words, compact: "under a minute", "45 min", "5 h 12 min",
 * "2 d 4 h". Null (no data) is an em dash.
 */
export function formatDuration(minutes: number | null): string {
  if (minutes === null) return '—';
  const total = Math.round(minutes);
  if (total < 1) return 'under a minute';
  if (total < 60) return `${total} min`;
  if (total < 24 * 60) {
    const hours = Math.floor(total / 60);
    const rest = total % 60;
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }
  const days = Math.floor(total / (24 * 60));
  const hours = Math.round((total % (24 * 60)) / 60);
  return hours ? `${days} d ${hours} h` : `${days} d`;
}

/**
 * The change from `previous` to `current` in percent, rounded; null when
 * there's nothing to compare with. `minBase` guards against huge, meaningless
 * percentages from a tiny previous value (e.g. 1 -> 203 tickets).
 */
export function percentChange(
  current: number | null,
  previous: number | null,
  minBase = 1,
): number | null {
  if (current === null || previous === null || previous < minBase) {
    return null;
  }
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Daily counts summed into weeks (7-day buckets from the first day), for long
 * periods where daily values are too noisy to read. Each bucket is dated by
 * its first day.
 */
export function weekly<T extends { date: string }>(
  days: readonly T[],
  keys: readonly (keyof T & string)[],
): T[] {
  const weeks: T[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const chunk = days.slice(i, i + 7);
    const week = { ...chunk[0]! };
    for (const key of keys) {
      (week as Record<string, unknown>)[key] = chunk.reduce(
        (sum, day) => sum + Number(day[key]),
        0,
      );
    }
    weeks.push(week);
  }
  return weeks;
}

/** "Nov 24" for a YYYY-MM-DD (UTC) day: axis ticks. */
export function formatDay(date: string): string {
  return dayFormat.format(new Date(`${date}T00:00:00Z`));
}

/** "Mon, Nov 24": tooltips and table rows. */
export function formatLongDay(date: string): string {
  return longDayFormat.format(new Date(`${date}T00:00:00Z`));
}
