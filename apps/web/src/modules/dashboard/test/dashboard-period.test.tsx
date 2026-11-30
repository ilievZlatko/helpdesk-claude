import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { parseDashboardPeriod, useDashboardPeriod } from '../dashboard-period';

describe('parseDashboardPeriod', () => {
  it('reads the presets and defaults to 30 days', () => {
    expect(parseDashboardPeriod('7')).toBe(7);
    expect(parseDashboardPeriod('90')).toBe(90);
    expect(parseDashboardPeriod(null)).toBe(30);
    expect(parseDashboardPeriod('14')).toBe(30);
  });
});

describe('useDashboardPeriod', () => {
  it('keeps the period in the URL, leaving out the default', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={['/?days=7']}>{children}</MemoryRouter>
    );
    const { result } = renderHook(
      () => ({ period: useDashboardPeriod(), location: useLocation() }),
      { wrapper },
    );
    expect(result.current.period[0]).toBe(7);

    act(() => result.current.period[1](90));
    expect(result.current.location.search).toBe('?days=90');
    act(() => result.current.period[1](30));
    expect(result.current.location.search).toBe('');
  });
});
