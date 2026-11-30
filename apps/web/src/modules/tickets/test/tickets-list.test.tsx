import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketListItem } from '@helpdesk/shared';
import { MemoryRouter, useLocation } from 'react-router';
import { apiErrorResponse, apiResponse, mockApiGet } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import type { ViewMode } from '@/lib/view-mode';
import { TicketsList } from '../tickets-list';

const ticket: TicketListItem = {
  id: 't_1',
  subject: "Paid for the course but can't access it",
  status: 'open',
  priority: 'high',
  category: 'technical_question',
  requesterEmail: 'hannah.becker@example.com',
  requesterName: 'Hannah Becker',
  assignee: { id: 'u_maya', name: 'Maya Thompson' },
  messageCount: 1,
  createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  updatedAt: new Date().toISOString(),
};
const unassigned: TicketListItem = {
  ...ticket,
  id: 't_2',
  subject: 'Do you offer a student discount?',
  status: 'resolved',
  priority: 'urgent',
  category: null,
  requesterName: null,
  requesterEmail: 'mei.lin@student.example.org',
  assignee: null,
};

const assignees = [
  { id: 'u_liam', name: 'Liam Chen' },
  { id: 'u_maya', name: 'Maya Thompson' },
];

/**
 * Stubs the API: `/api/tickets/assignees` answers with `assignees`, and
 * every ticket list request with `tickets()` (a page, or an error).
 */
function mockApi(tickets: () => Promise<unknown>) {
  const get = mockApiGet();
  get.mockImplementation((url: string) =>
    url === '/api/tickets/assignees'
      ? Promise.resolve(apiResponse({ assignees }))
      : (tickets() as Promise<never>),
  );
  return get;
}

function page(tickets: TicketListItem[], total = tickets.length, n = 1) {
  return () =>
    Promise.resolve(apiResponse({ tickets, total, page: n, pageSize: 10 }));
}

/** The ticket list requests made, in order. */
function listCalls(get: ReturnType<typeof mockApiGet>) {
  return get.mock.calls
    .map(([url]) => url)
    .filter((url) => url !== '/api/tickets/assignees');
}

/** Shows the current URL query, to check what the list wrote there. */
function LocationProbe() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderList(url = '/tickets', view: ViewMode = 'table') {
  renderWithQuery(
    <MemoryRouter initialEntries={[url]}>
      <TicketsList view={view} currentUserId="u_maya" />
      <LocationProbe />
    </MemoryRouter>,
  );
}

const search = () => screen.getByTestId('search').textContent;

async function bodyRows() {
  await screen.findByRole('table');
  return screen.getAllByRole('row').slice(1);
}

/** Opens a column's filter in the header and applies one option. */
async function filterBy(
  user: ReturnType<typeof userEvent.setup>,
  column: string,
  option: string,
) {
  const [funnel] = screen.getAllByRole('button', {
    name: `Filter by ${column}`,
  });
  await user.click(funnel!);
  await user.click(await screen.findByRole('radio', { name: option }));
  await user.click(screen.getByRole('button', { name: 'Apply' }));
}

describe('TicketsList', () => {
  it('shows a loading state, then the tickets', async () => {
    const get = mockApi(page([ticket, unassigned]));
    renderList();

    expect(
      screen.getByRole('status', { name: 'Loading tickets' }),
    ).toBeInTheDocument();
    const [first, second] = await bodyRows();
    expect(listCalls(get)).toEqual(['/api/tickets']);

    const cells = within(first!);
    expect(cells.getByText(ticket.subject)).toBeInTheDocument();
    expect(cells.getByText('Hannah Becker')).toBeInTheDocument();
    expect(cells.getAllByText('Open')[0]).toBeInTheDocument();
    expect(cells.getAllByText('High')[0]).toBeInTheDocument();
    expect(cells.getByText('Technical question')).toBeInTheDocument();
    expect(cells.getByText('Maya Thompson')).toBeInTheDocument();
    expect(cells.getByText('3 hours ago')).toBeInTheDocument();

    const other = within(second!);
    expect(other.getByText('mei.lin@student.example.org')).toBeInTheDocument();
    expect(other.getByText('Unclassified')).toBeInTheDocument();
    expect(other.getByText('Unassigned')).toBeInTheDocument();
    expect(screen.getByText('Showing 1–2 of 2 tickets')).toBeInTheDocument();
  });

  it('sorts newest first and pages by 10 by default', async () => {
    mockApi(page([ticket], 25));
    renderList();
    await bodyRows();
    expect(
      screen.getByRole('columnheader', { name: /Created/ }),
    ).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByText('Showing 1–10 of 25 tickets')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
  });

  it('lets every column sort and filter', async () => {
    mockApi(page([ticket]));
    renderList();
    await bodyRows();
    for (const column of [
      'Ticket',
      'Status',
      'Priority',
      'Category',
      'Assignee',
      'Created',
    ]) {
      expect(screen.getByRole('button', { name: column })).toBeInTheDocument();
      expect(
        screen.getAllByRole('button', { name: `Filter by ${column}` })[0],
      ).toBeInTheDocument();
    }
  });

  it('loads the view in the URL', async () => {
    const get = mockApi(page([ticket]));
    renderList('/tickets?status=open&sort=priority&page=2');
    await bodyRows();
    expect(listCalls(get)).toEqual([
      '/api/tickets?page=2&sort=priority&status=open',
    ]);
  });

  it('sorts by each column in its natural first order', async () => {
    const user = userEvent.setup();
    const get = mockApi(page([ticket]));
    renderList();
    await bodyRows();
    const header = (name: string) => screen.getByRole('button', { name });

    await user.click(header('Priority'));
    expect(search()).toBe('?sort=priority');
    await user.click(header('Priority'));
    expect(search()).toBe('?sort=priority&order=asc');
    await user.click(header('Ticket'));
    expect(search()).toBe('?sort=subject&order=asc');
    await user.click(header('Assignee'));
    expect(search()).toBe('?sort=assignee&order=asc');
    await user.click(header('Created'));
    expect(search()).toBe('');
    await waitFor(() =>
      expect(listCalls(get)).toContain('/api/tickets?sort=assignee&order=asc'),
    );
  });

  it('filters on the server and goes back to page 1', async () => {
    const user = userEvent.setup();
    const get = mockApi(page([ticket], 45));
    renderList('/tickets?page=2');
    await bodyRows();

    await filterBy(user, 'Status', 'Resolved');
    expect(search()).toBe('?status=resolved');

    await user.click(
      screen.getAllByRole('button', { name: 'Filter by Ticket' })[0]!,
    );
    await user.type(
      screen.getByRole('searchbox', { name: 'Subject, name or email' }),
      'refund{Enter}',
    );
    expect(search()).toBe('?status=resolved&search=refund');
    await waitFor(() =>
      expect(listCalls(get).at(-1)).toBe(
        '/api/tickets?status=resolved&search=refund',
      ),
    );
  });

  it('filters by assignee, category and age', async () => {
    const user = userEvent.setup();
    mockApi(page([ticket]));
    renderList();
    await bodyRows();

    // "Me" stands in for the signed-in user, who isn't listed again.
    const [funnel] = screen.getAllByRole('button', {
      name: 'Filter by Assignee',
    });
    await user.click(funnel!);
    expect(
      await screen.findByRole('radio', { name: 'Liam Chen' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Maya Thompson' })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Liam Chen' }));
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(search()).toBe('?assignee=u_liam');

    await filterBy(user, 'Category', 'Unclassified');
    await filterBy(user, 'Created', 'Past 7 days');
    expect(search()).toBe(
      '?category=unclassified&assignee=u_liam&createdWithin=7',
    );

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(search()).toBe('');
  });

  it('pages through the tickets', async () => {
    const user = userEvent.setup();
    const get = mockApi(page([ticket], 45));
    renderList();
    await bodyRows();
    expect(screen.getByText('Page 1 of 5')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(search()).toBe('?page=2');
    await waitFor(() =>
      expect(listCalls(get).at(-1)).toBe('/api/tickets?page=2'),
    );
  });

  it('shows cards, with sorting and filters in the toolbar', async () => {
    const user = userEvent.setup();
    mockApi(page([ticket, unassigned]));
    renderList('/tickets', 'grid');

    expect(
      await screen.findByRole('article', { name: ticket.subject }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('list', { name: 'tickets' }).children).toHaveLength(
      2,
    );

    // No headers in card view: the toolbar sorts and filters.
    await user.click(screen.getByRole('button', { name: 'Sorted descending' }));
    expect(search()).toBe('?order=asc');
    await filterBy(user, 'Priority', 'Urgent');
    expect(search()).toBe('?order=asc&priority=urgent');
  });

  it('shows placeholder cards while loading in card view', () => {
    mockApi(() => new Promise(() => {}));
    renderList('/tickets', 'grid');
    expect(
      screen.getByRole('status', { name: 'Loading tickets' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table', { hidden: true })).toBeNull();
  });

  it('says when there are no tickets at all', async () => {
    mockApi(page([]));
    renderList();
    expect(await screen.findByText(/No tickets yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });

  it('offers to clear filters that match nothing', async () => {
    const user = userEvent.setup();
    mockApi(page([]));
    renderList('/tickets?status=closed&sort=priority');

    const row = (await bodyRows())[0]!;
    await user.click(
      within(row).getByRole('button', { name: 'Clear filters' }),
    );
    expect(search()).toBe('?sort=priority');
  });

  it('offers the first page when the page is past the end', async () => {
    const user = userEvent.setup();
    mockApi(page([], 5, 9));
    renderList('/tickets?page=9');

    await user.click(
      await screen.findByRole('button', { name: 'Go to the first page' }),
    );
    expect(search()).toBe('');
  });

  it('shows an error with a retry button', async () => {
    const user = userEvent.setup();
    let calls = 0;
    mockApi(() =>
      ++calls === 1 ? Promise.reject(apiErrorResponse(500)) : page([ticket])(),
    );
    renderList();

    expect(
      await screen.findByText('Could not load tickets.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(ticket.subject)).toBeInTheDocument();
  });
});
