import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketDetail } from '@helpdesk/shared';
import {
  apiErrorResponse,
  apiNetworkError,
  apiResponse,
  mockApiPost,
} from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { ReplyForm } from '../components/reply-form';
import { ticketQueryKey } from '../tickets-api';
import { detailFixture } from './ticket-fixtures';

const ticket: TicketDetail = { ...detailFixture, requesterName: 'Marcus' };

const replyBox = () => screen.getByRole('textbox', { name: 'Reply to Marcus' });
const sendButton = () => screen.getByRole('button', { name: 'Send reply' });

describe('ReplyForm', () => {
  it('sends the reply, shows the updated ticket and clears the box', async () => {
    const replied: TicketDetail = { ...ticket, messageCount: 1 };
    const post = mockApiPost().mockResolvedValue(apiResponse(replied, 201));
    const { queryClient } = renderWithQuery(<ReplyForm ticket={ticket} />);

    await userEvent.type(replyBox(), '  Try resetting your password. ');
    await userEvent.click(sendButton());

    expect(post).toHaveBeenCalledWith('/api/tickets/t_1/replies', {
      body: 'Try resetting your password.',
    });
    await waitFor(() => expect(replyBox()).toHaveValue(''));
    expect(queryClient.getQueryData(ticketQueryKey('t_1'))).toEqual(replied);
  });

  it('sends with ⌘/Ctrl+Enter', async () => {
    const post = mockApiPost().mockResolvedValue(apiResponse(ticket, 201));
    renderWithQuery(<ReplyForm ticket={ticket} />);

    await userEvent.type(replyBox(), 'Thanks!{Control>}{Enter}{/Control}');
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/tickets/t_1/replies', {
        body: 'Thanks!',
      }),
    );
  });

  it('asks for a reply instead of sending a blank one', async () => {
    const post = mockApiPost();
    renderWithQuery(<ReplyForm ticket={ticket} />);

    await userEvent.type(replyBox(), '   ');
    await userEvent.click(sendButton());

    expect(await screen.findByText('Write a reply first.')).toBeInTheDocument();
    expect(replyBox()).toHaveAttribute('aria-invalid', 'true');
    expect(post).not.toHaveBeenCalled();
  });

  it('turns the controls off while it sends', async () => {
    mockApiPost().mockReturnValue(new Promise(() => {}));
    renderWithQuery(<ReplyForm ticket={ticket} />);

    await userEvent.type(replyBox(), 'Hello');
    await userEvent.click(sendButton());

    expect(
      await screen.findByRole('button', { name: 'Sending…' }),
    ).toBeDisabled();
    expect(replyBox()).toBeDisabled();
  });

  it.each([
    [
      apiErrorResponse(409),
      'This ticket was closed, so it can no longer get replies.',
    ],
    [apiErrorResponse(404), 'This ticket no longer exists.'],
    [apiNetworkError(), 'Could not save the change. Try again.'],
  ])('explains a failure and keeps the text (%s)', async (error, message) => {
    mockApiPost().mockRejectedValue(error);
    renderWithQuery(<ReplyForm ticket={ticket} />);

    await userEvent.type(replyBox(), 'Hello');
    await userEvent.click(sendButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(replyBox()).toHaveValue('Hello');
  });

  it('addresses the requester by email when there is no name', () => {
    renderWithQuery(<ReplyForm ticket={{ ...ticket, requesterName: null }} />);
    expect(
      screen.getByRole('textbox', { name: 'Reply to marcus@example.net' }),
    ).toBeInTheDocument();
  });

  it('is replaced by a note on a closed ticket', () => {
    renderWithQuery(<ReplyForm ticket={{ ...ticket, status: 'closed' }} />);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'This ticket is closed, so it can no longer get replies.',
      ),
    ).toBeInTheDocument();
  });
});
