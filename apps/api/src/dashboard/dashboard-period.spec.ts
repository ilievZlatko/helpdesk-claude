import { dashboardWindow, windowDates } from './dashboard-period.js';

describe('dashboardWindow', () => {
  const now = new Date('2026-11-30T17:45:00.000Z');

  it('covers the last N UTC days, today included', () => {
    expect(dashboardWindow(7, now)).toEqual({
      days: 7,
      from: new Date('2026-11-24T00:00:00.000Z'),
      to: now,
      previousFrom: new Date('2026-11-17T00:00:00.000Z'),
    });
  });

  it('lists each day of the window', () => {
    expect(windowDates(dashboardWindow(7, now))).toEqual([
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
    ]);
    expect(windowDates(dashboardWindow(90, now))).toHaveLength(90);
  });
});
