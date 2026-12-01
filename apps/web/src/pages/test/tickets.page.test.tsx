import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { apiResponse, mockApiGet } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { TICKETS_VIEW_STORAGE_KEY } from '@/modules/tickets/tickets-view';
import { TicketsPage } from '../tickets.page';

vi.mock('@/modules/auth/auth-client', () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: 'u_maya' } }, isPending: false }),
  },
}));

const ticket = {
  id: 't_1',
  subject: 'Login loop on Safari',
  status: 'open',
  priority: 'normal',
  category: 'technical_question',
  requesterEmail: 'tom.henderson@example.com',
  requesterName: 'Tom Henderson',
  assignee: null,
  messageCount: 2,
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-11-30T11:00:00.000Z',
};

function renderPage() {
  mockApiGet().mockImplementation((url: string) =>
    Promise.resolve(
      url === '/api/tickets/assignees'
        ? apiResponse({ assignees: [] })
        : apiResponse({ tickets: [ticket], total: 1, page: 1, pageSize: 10 }),
    ),
  );
  renderWithQuery(
    <MemoryRouter initialEntries={['/tickets']}>
      <TicketsPage />
    </MemoryRouter>,
  );
}

/** The element the page header's title and actions share. */
function pageHeader() {
  return screen.getByRole('heading', { level: 1, name: 'Tickets' })
    .parentElement!.parentElement!;
}

describe('TicketsPage', () => {
  afterEach(() => localStorage.clear());

  it('shows the table in a card, with the view switch next to the title', async () => {
    renderPage();
    const table = await screen.findByRole('table');
    expect(table.closest('[data-slot="card"]')).not.toBeNull();
    expect(
      within(pageHeader()).getByRole('button', { name: 'Table view' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches to cards laid out on the page, and remembers it', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('table');

    await user.click(
      within(pageHeader()).getByRole('button', { name: 'Card view' }),
    );
    const card = await screen.findByRole('article', { name: ticket.subject });
    expect(screen.queryByRole('table')).toBeNull();
    // No card frames the list of cards.
    expect(
      screen
        .getByRole('list', { name: 'tickets' })
        .closest('[data-slot="card"]'),
    ).toBeNull();
    expect(card).toBeInTheDocument();
    expect(localStorage.getItem(TICKETS_VIEW_STORAGE_KEY)).toBe('grid');
  });

  it('opens in the view chosen last time', async () => {
    localStorage.setItem(TICKETS_VIEW_STORAGE_KEY, 'grid');
    renderPage();
    expect(
      await screen.findByRole('list', { name: 'tickets' }),
    ).toBeInTheDocument();
  });
});
