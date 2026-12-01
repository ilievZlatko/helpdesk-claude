import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketDetail } from '@helpdesk/shared';
import {
  apiErrorResponse,
  apiNetworkError,
  apiResponse,
  mockApiGet,
  mockApiPatch,
} from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { AssigneePicker } from '../components/assignee-picker';
import { ticketQueryKey } from '../tickets-api';

const maya = { id: 'u_maya', name: 'Maya Thompson' };
const liam = { id: 'u_liam', name: 'Liam Chen' };

const ticket: TicketDetail = {
  id: 't_1',
  subject: 'Charged twice',
  status: 'open',
  priority: 'normal',
  category: null,
  requesterEmail: 'marcus@example.net',
  requesterName: null,
  assignee: null,
  messageCount: 0,
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-11-30T10:00:00.000Z',
  resolvedAt: null,
  closedAt: null,
  messages: [],
};

function renderPicker(shown: TicketDetail = ticket, currentUserId = maya.id) {
  mockApiGet().mockResolvedValue(apiResponse({ assignees: [liam, maya] }));
  return renderWithQuery(
    <AssigneePicker ticket={shown} currentUserId={currentUserId} />,
  );
}

const assigneeSelect = () => screen.getByRole('combobox', { name: 'Assignee' });

describe('AssigneePicker', () => {
  it('shows an unassigned ticket and offers "Assign to me"', () => {
    renderPicker();
    expect(assigneeSelect()).toHaveTextContent('Unassigned');
    expect(
      screen.getByRole('button', { name: 'Assign to me' }),
    ).toBeInTheDocument();
  });

  it('assigns the ticket to the signed-in user', async () => {
    const patch = mockApiPatch().mockResolvedValue(
      apiResponse({ ...ticket, assignee: maya }),
    );
    const { queryClient } = renderPicker();

    await userEvent.click(screen.getByRole('button', { name: 'Assign to me' }));

    expect(patch).toHaveBeenCalledWith('/api/tickets/t_1', {
      assigneeId: 'u_maya',
    });
    await waitFor(() =>
      expect(
        queryClient.getQueryData<TicketDetail>(ticketQueryKey('t_1'))?.assignee,
      ).toEqual(maya),
    );
  });

  it('assigns the ticket to someone picked from the list', async () => {
    // Still saving.
    const patch = mockApiPatch().mockReturnValue(new Promise(() => {}));
    renderPicker();

    await userEvent.click(assigneeSelect());
    expect(
      await screen.findByRole('option', { name: 'Maya Thompson (me)' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: 'Liam Chen' }));

    expect(patch).toHaveBeenCalledWith('/api/tickets/t_1', {
      assigneeId: 'u_liam',
    });
    // Shown while it saves, with the controls off.
    expect(assigneeSelect()).toHaveTextContent('Liam Chen');
    expect(assigneeSelect()).toBeDisabled();
  });

  it('puts the ticket back in the queue', async () => {
    const patch = mockApiPatch().mockResolvedValue(apiResponse(ticket));
    renderPicker({ ...ticket, assignee: liam });

    await userEvent.click(assigneeSelect());
    await userEvent.click(
      await screen.findByRole('option', { name: 'Unassigned' }),
    );
    expect(patch).toHaveBeenCalledWith('/api/tickets/t_1', {
      assigneeId: null,
    });
  });

  it('hides "Assign to me" when the ticket is already the user\'s', () => {
    renderPicker({ ...ticket, assignee: maya });
    expect(assigneeSelect()).toHaveTextContent('Maya Thompson (me)');
    expect(
      screen.queryByRole('button', { name: 'Assign to me' }),
    ).not.toBeInTheDocument();
  });

  it('still shows an assignee who can no longer be assigned', () => {
    const gone = { id: 'u_gone', name: 'Former Agent' };
    renderPicker({ ...ticket, assignee: gone });
    expect(assigneeSelect()).toHaveTextContent('Former Agent');
  });

  it.each([
    [apiErrorResponse(400), 'This person can no longer be assigned tickets.'],
    [apiErrorResponse(404), 'This ticket no longer exists.'],
    [apiNetworkError(), 'Could not save the change. Try again.'],
  ])('explains a failure (%s)', async (error, message) => {
    mockApiPatch().mockRejectedValue(error);
    renderPicker();
    await userEvent.click(screen.getByRole('button', { name: 'Assign to me' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    // Back to what the ticket has.
    expect(assigneeSelect()).toHaveTextContent('Unassigned');
  });
});
