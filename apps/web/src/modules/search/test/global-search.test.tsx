import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketListItem, TicketListResponse } from '@helpdesk/shared';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { apiNetworkError, apiResponse, mockApiGet } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { GlobalSearch } from '../global-search';

function ticket(id: string, subject: string): TicketListItem {
  return {
    id,
    subject,
    status: 'open',
    priority: 'normal',
    category: null,
    requesterEmail: `${id}@example.net`,
    requesterName: id === 't_1' ? 'Ahmed Hassan' : null,
    assignee: null,
    messageCount: 1,
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
  };
}

function page(tickets: TicketListItem[], total = tickets.length) {
  const body: TicketListResponse = { tickets, total, page: 1, pageSize: 6 };
  return apiResponse(body);
}

/** Shows where the app went. */
function Location() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname + location.search}</p>;
}

function renderSearch() {
  renderWithQuery(
    <MemoryRouter>
      <GlobalSearch />
      <Routes>
        <Route path="*" element={<Location />} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const field = () => screen.getByRole('combobox', { name: 'Search tickets' });
const location = () => screen.getByTestId('location');

describe('GlobalSearch', () => {
  it('searches tickets as you type and shows the matches', async () => {
    const get = mockApiGet().mockResolvedValue(
      page(
        [ticket('t_1', '2FA code not arriving'), ticket('t_2', '2FA reset')],
        9,
      ),
    );
    const user = renderSearch();

    await user.type(field(), '2fa');

    expect(
      await screen.findByRole('option', { name: /2FA code not arriving/ }),
    ).toHaveTextContent('Ahmed Hassan');
    expect(screen.getByRole('option', { name: /2FA reset/ })).toHaveTextContent(
      't_2@example.net',
    );
    expect(
      screen.getByRole('option', { name: 'See all 9 results' }),
    ).toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    // Debounced: one request for the whole term, not one per letter.
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    expect(get.mock.calls[0]?.[0]).toBe('/api/tickets?pageSize=6&search=2fa');
  });

  it('does not search for a single letter', async () => {
    const get = mockApiGet();
    const user = renderSearch();

    await user.type(field(), 'a');

    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(get).not.toHaveBeenCalled();
  });

  it('opens a ticket when it is clicked, and clears the field', async () => {
    mockApiGet().mockResolvedValue(page([ticket('t_1', 'Login broken')]));
    const user = renderSearch();

    await user.type(field(), 'login');
    await user.click(
      await screen.findByRole('option', { name: /Login broken/ }),
    );

    expect(location()).toHaveTextContent('/tickets/t_1');
    expect(field()).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('chooses with the arrow keys and opens with Enter', async () => {
    mockApiGet().mockResolvedValue(
      page([ticket('t_1', 'Login broken'), ticket('t_2', 'Login slow')]),
    );
    const user = renderSearch();

    await user.type(field(), 'login');
    await screen.findByRole('option', { name: /Login slow/ });
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}');

    expect(screen.getByRole('option', { name: /Login slow/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(field()).toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: /Login slow/ }).id,
    );

    await user.keyboard('{Enter}');
    expect(location()).toHaveTextContent('/tickets/t_2');
  });

  it('shows every result on the tickets page on Enter with nothing chosen', async () => {
    mockApiGet().mockResolvedValue(page([ticket('t_1', 'Refund')], 12));
    const user = renderSearch();

    await user.type(field(), ' refund {Enter}');

    expect(location()).toHaveTextContent('/tickets?search=refund');
  });

  it('says when nothing matches', async () => {
    mockApiGet().mockResolvedValue(page([]));
    const user = renderSearch();

    await user.type(field(), 'zzz');

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'No tickets match “zzz”.',
      ),
    );
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('says when the search fails', async () => {
    mockApiGet().mockRejectedValue(apiNetworkError());
    const user = renderSearch();

    await user.type(field(), 'help');

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Search failed. Try again.',
      ),
    );
  });

  it('closes on Escape, then clears on a second Escape', async () => {
    mockApiGet().mockResolvedValue(page([ticket('t_1', 'Login broken')]));
    const user = renderSearch();

    await user.type(field(), 'login');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(field()).toHaveValue('login');

    await user.keyboard('{Escape}');
    expect(field()).toHaveValue('');
  });

  it('closes when focus leaves it', async () => {
    mockApiGet().mockResolvedValue(page([ticket('t_1', 'Login broken')]));
    const user = renderSearch();

    await user.type(field(), 'login');
    await screen.findByRole('listbox');
    await user.tab();

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('focuses the field with ⌘K or Ctrl+K', async () => {
    const user = renderSearch();
    expect(field()).not.toHaveFocus();

    await user.keyboard('{Meta>}k{/Meta}');
    expect(field()).toHaveFocus();

    field().blur();
    await user.keyboard('{Control>}K{/Control}');
    expect(field()).toHaveFocus();
  });
});
