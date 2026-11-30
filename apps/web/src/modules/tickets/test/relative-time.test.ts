import { formatDateTime, formatRelativeTime } from '../relative-time';

const now = Date.parse('2026-11-30T12:00:00.000Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatRelativeTime', () => {
  it.each([
    [30_000, 'just now'],
    [5 * MINUTE, '5 minutes ago'],
    [3 * HOUR + 10 * MINUTE, '3 hours ago'],
    [DAY + HOUR, 'yesterday'],
    [4 * DAY, '4 days ago'],
  ])('%i ms ago is "%s"', (elapsed, expected) => {
    expect(formatRelativeTime(ago(elapsed), now)).toBe(expected);
  });

  it('shows the date after a week', () => {
    expect(formatRelativeTime('2026-11-12T09:00:00.000Z', now)).toBe(
      'Nov 12, 2026',
    );
  });
});

describe('formatDateTime', () => {
  it('includes the date and time', () => {
    expect(formatDateTime('2026-11-12T09:00:00.000Z')).toMatch(
      /^Nov 12, 2026, \d{1,2}:\d{2}/,
    );
  });
});
