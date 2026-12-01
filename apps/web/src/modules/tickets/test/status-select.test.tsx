import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketDetail } from '@helpdesk/shared';
import { apiErrorResponse, apiResponse, mockApiPatch } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { StatusSelect } from '../components/status-select';
import { ticketQueryKey } from '../tickets-api';
import { detailFixture as ticket } from './ticket-fixtures';

const statusSelect = () => screen.getByRole('combobox', { name: 'Status' });

/** The status options the open select offers, in order. */
async function openOptions() {
  await userEvent.click(statusSelect());
  await screen.findAllByRole('option');
  return screen.getAllByRole('option').map((option) => option.textContent);
}

describe('StatusSelect', () => {
  it.each([
    ['open', ['Open', 'Resolved', 'Closed']],
    ['resolved', ['Open', 'Resolved', 'Closed']],
  ] as const)('offers the moves allowed from %s', async (status, options) => {
    renderWithQuery(<StatusSelect ticket={{ ...ticket, status }} />);
    expect(statusSelect()).toHaveTextContent(
      status === 'open' ? 'Open' : 'Resolved',
    );
    expect(await openOptions()).toEqual(options);
  });

  it('is off for a closed ticket', () => {
    renderWithQuery(<StatusSelect ticket={{ ...ticket, status: 'closed' }} />);
    expect(statusSelect()).toBeDisabled();
    expect(screen.getByText('Closed tickets are final.')).toBeInTheDocument();
  });

  it('resolves the ticket', async () => {
    const resolved: TicketDetail = {
      ...ticket,
      status: 'resolved',
      resolvedAt: '2026-11-30T12:00:00.000Z',
    };
    const patch = mockApiPatch().mockResolvedValue(apiResponse(resolved));
    const { queryClient } = renderWithQuery(<StatusSelect ticket={ticket} />);

    await openOptions();
    await userEvent.click(screen.getByRole('option', { name: 'Resolved' }));

    expect(patch).toHaveBeenCalledWith('/api/tickets/t_1', {
      status: 'resolved',
    });
    await waitFor(() =>
      expect(queryClient.getQueryData(ticketQueryKey('t_1'))).toEqual(resolved),
    );
  });

  it('shows the new status while it saves', async () => {
    mockApiPatch().mockReturnValue(new Promise(() => {}));
    renderWithQuery(
      <StatusSelect ticket={{ ...ticket, status: 'resolved' }} />,
    );

    await openOptions();
    await userEvent.click(screen.getByRole('option', { name: 'Closed' }));

    expect(statusSelect()).toHaveTextContent('Closed');
    expect(statusSelect()).toBeDisabled();
  });

  it('explains a refused change and refetches the ticket', async () => {
    mockApiPatch().mockRejectedValue(apiErrorResponse(409));
    const { queryClient } = renderWithQuery(<StatusSelect ticket={ticket} />);
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await openOptions();
    await userEvent.click(screen.getByRole('option', { name: 'Resolved' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Someone else changed this ticket. It now shows the latest version.',
    );
    expect(statusSelect()).toHaveTextContent('Open');
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ticketQueryKey('t_1'),
    });
  });
});
