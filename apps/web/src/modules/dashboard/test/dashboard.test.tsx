import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DashboardStats } from '@helpdesk/shared';
import { MemoryRouter, useLocation } from 'react-router';
import { apiErrorResponse, apiResponse, mockApiGet } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { Dashboard } from '../dashboard';

function stats(days = 30): DashboardStats {
  return {
    period: {
      days,
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-11-30T12:00:00.000Z',
    },
    open: { total: 26, urgent: 3, high: 9 },
    newTickets: { count: 84, previousCount: 57 },
    unassigned: { count: 11, oldestCreatedAt: null },
    firstResponse: { minutes: 300, previousMinutes: 220 },
    resolution: { minutes: 962, previousMinutes: 1029 },
    volume: Array.from({ length: days }, (_, i) => ({
      date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10),
      created: i % 4,
      resolved: i % 3,
    })),
    backlogByPriority: [
      { priority: 'low', count: 6 },
      { priority: 'normal', count: 8 },
      { priority: 'high', count: 9 },
      { priority: 'urgent', count: 3 },
    ],
    categories: [
      { category: 'general_question', count: 30 },
      { category: 'technical_question', count: 31 },
      { category: 'refund_request', count: 20 },
      { category: 'unclassified', count: 3 },
    ],
    agents: [{ id: 'u_liam', name: 'Liam Chen', open: 7, resolved: 12 }],
    needsAttention: [],
  };
}

function LocationProbe() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderDashboard(url = '/') {
  renderWithQuery(
    <MemoryRouter initialEntries={[url]}>
      <Dashboard />
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('Dashboard', () => {
  it('loads the last 30 days and shows the headline numbers', async () => {
    const get = mockApiGet().mockResolvedValue(apiResponse(stats()));
    renderDashboard();

    expect(
      screen.getByRole('status', { name: 'Loading the dashboard' }),
    ).toBeInTheDocument();
    const figures = await screen.findByRole('region', { name: 'Key figures' });
    expect(get).toHaveBeenCalledWith('/api/dashboard/stats?days=30');

    expect(
      within(figures).getByRole('link', { name: /Open tickets 26/ }),
    ).toHaveAttribute('href', '/tickets?status=open');
    expect(figures).toHaveTextContent('3 urgent · 9 high priority');
    expect(
      within(figures).getByRole('link', { name: /New tickets 84/ }),
    ).toHaveAttribute('href', '/tickets?createdWithin=30');
    expect(figures).toHaveTextContent('47%vs previous 30 days');
    expect(figures).toHaveTextContent('The queue is empty');
    expect(figures).toHaveTextContent('5 h');
    expect(figures).toHaveTextContent('16 h 2 min');
  });

  it('switches the period, keeping it in the URL', async () => {
    const user = userEvent.setup();
    const get = mockApiGet().mockImplementation((url: string) =>
      Promise.resolve(apiResponse(stats(url.endsWith('=7') ? 7 : 30))),
    );
    renderDashboard();
    await screen.findByRole('region', { name: 'Key figures' });

    await user.click(screen.getByRole('button', { name: '7 days' }));
    expect(screen.getByTestId('search')).toHaveTextContent('?days=7');
    expect(get).toHaveBeenLastCalledWith('/api/dashboard/stats?days=7');
    expect(
      await screen.findByText('New and resolved tickets per day, last 7 days'),
    ).toBeInTheDocument();
  });

  it('plots weeks for 90 days', async () => {
    mockApiGet().mockResolvedValue(apiResponse(stats(90)));
    renderDashboard('/?days=90');
    expect(
      await screen.findByText(
        'New and resolved tickets per week, last 90 days',
      ),
    ).toBeInTheDocument();
  });

  it('shows each chart as a table on request', async () => {
    const user = userEvent.setup();
    mockApiGet().mockResolvedValue(apiResponse(stats()));
    renderDashboard();
    await screen.findByRole('region', { name: 'Key figures' });

    await user.click(
      screen
        .getByRole('group', { name: 'Open by priority: display' })
        .querySelector('[aria-label="Show table"]') as HTMLElement,
    );
    const table = screen.getByRole('table', {
      name: 'Open tickets by priority',
    });
    expect(
      within(table)
        .getAllByRole('row')
        .map((r) => r.textContent),
    ).toEqual(['PriorityOpen tickets', 'Urgent3', 'High9', 'Normal8', 'Low6']);

    await user.click(
      screen
        .getByRole('group', { name: 'Team workload: display' })
        .querySelector('[aria-label="Show table"]') as HTMLElement,
    );
    expect(
      screen.getByRole('table', {
        name: 'Open and resolved tickets per person',
      }),
    ).toHaveTextContent('Liam Chen712');
  });

  it('shows an error with a retry button', async () => {
    const user = userEvent.setup();
    mockApiGet()
      .mockRejectedValueOnce(apiErrorResponse(500))
      .mockResolvedValue(apiResponse(stats()));
    renderDashboard();

    expect(
      await screen.findByText('Could not load the dashboard.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('region', { name: 'Key figures' }),
    ).toBeInTheDocument();
  });
});
