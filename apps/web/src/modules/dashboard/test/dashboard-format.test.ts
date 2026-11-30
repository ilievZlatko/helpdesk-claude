import {
  formatCount,
  formatDay,
  formatDuration,
  formatLongDay,
  percentChange,
  weekly,
} from '../dashboard-format';

describe('formatDuration', () => {
  it.each([
    [null, '—'],
    [0.4, 'under a minute'],
    [45, '45 min'],
    [60, '1 h'],
    [312, '5 h 12 min'],
    [1440, '1 d'],
    [3120, '2 d 4 h'],
  ])('%s minutes is "%s"', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });
});

describe('percentChange', () => {
  it('compares with the previous value', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(75, 100)).toBe(-25);
  });

  it('has nothing to say without a usable previous value', () => {
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(null, 10)).toBeNull();
    expect(percentChange(10, null)).toBeNull();
    expect(percentChange(203, 1, 10)).toBeNull();
  });
});

describe('weekly', () => {
  it('sums days into 7-day buckets dated by their first day', () => {
    const days = Array.from({ length: 9 }, (_, i) => ({
      date: `2026-11-0${i + 1}`,
      created: 1,
      resolved: i,
    }));
    expect(weekly(days, ['created', 'resolved'])).toEqual([
      { date: '2026-11-01', created: 7, resolved: 21 },
      { date: '2026-11-08', created: 2, resolved: 15 },
    ]);
  });
});

describe('formatters', () => {
  it('formats counts and days', () => {
    expect(formatCount(12345)).toBe('12,345');
    expect(formatDay('2026-11-24')).toBe('Nov 24');
    expect(formatLongDay('2026-11-24')).toBe('Tue, Nov 24');
  });
});
