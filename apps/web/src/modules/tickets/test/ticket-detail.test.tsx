import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketDetail } from '@helpdesk/shared';
import { MemoryRouter } from 'react-router';
import {
  apiErrorResponse,
  apiNetworkError,
  apiResponse,
  mockApiGet,
} from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { TicketDetailView } from '../ticket-detail';

const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

const ticket: TicketDetail = {
  id: 't_1',
  subject: 'Charged twice for my subscription',
  status: 'resolved',
  priority: 'high',
  category: 'refund_request',
  requesterEmail: 'marcus.j@example.net',
  requesterName: 'Marcus Johnson',
  assignee: { id: 'u_priya', name: 'Priya Nair' },
  messageCount: 2,
  createdAt: hoursAgo(5),
  updatedAt: hoursAgo(2),
  resolvedAt: hoursAgo(2),
  closedAt: null,
  messages: [
    {
      id: 'm_1',
      direction: 'inbound',
      senderType: 'customer',
      fromEmail: 'marcus.j@example.net',
      fromName: 'Marcus Johnson',
      subject: 'Charged twice for my subscription',
      textBody: 'I was charged twice for my monthly plan.',
      attachments: [
        {
          name: 'statement.pdf',
          contentType: 'application/pdf',
          size: 245_000,
        },
      ],
      author: null,
      deliveryStatus: null,
      sentAt: hoursAgo(5),
    },
    {
      id: 'm_2',
      direction: 'outbound',
      senderType: 'agent',
      fromEmail: 'support@example.com',
      fromName: 'Support',
      subject: 'Re: Charged twice for my subscription',
      textBody: null,
      attachments: [],
      author: { id: 'u_priya', name: 'Priya Nair' },
      deliveryStatus: 'pending',
      sentAt: hoursAgo(2),
    },
  ],
};

function renderDetail(
  state: unknown = { listSearch: '?status=resolved' },
  id = 't_1',
) {
  return renderWithQuery(
    <MemoryRouter initialEntries={[{ pathname: `/tickets/${id}`, state }]}>
      <TicketDetailView ticketId={id} />
    </MemoryRouter>,
  );
}

describe('TicketDetailView', () => {
  it('shows the ticket and its details', async () => {
    const get = mockApiGet().mockResolvedValue(apiResponse(ticket));
    renderDetail();

    expect(
      await screen.findByRole('heading', { level: 1, name: ticket.subject }),
    ).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/api/tickets/t_1');
    expect(screen.getByText(/opened 5 hours ago/)).toBeInTheDocument();
    // The status, priority and category badges.
    const badges = screen.getByText('High').parentElement!;
    expect(badges).toHaveTextContent('ResolvedHighRefund request');

    const details = screen.getByRole('region', { name: 'Details' });
    expect(details).toHaveTextContent('Priya Nair');
    expect(
      within(details).getByRole('link', { name: 'marcus.j@example.net' }),
    ).toHaveAttribute('href', 'mailto:marcus.j@example.net');
    expect(details).toHaveTextContent('Resolved2 hours ago');
    expect(details).not.toHaveTextContent('Closed');
  });

  it('shows the thread, oldest first', async () => {
    mockApiGet().mockResolvedValue(apiResponse(ticket));
    renderDetail();

    const messages = await screen.findByRole('heading', { name: 'Messages 2' });
    expect(messages).toBeInTheDocument();
    const [email, reply] = screen.getAllByRole('article');
    expect(email).toHaveAccessibleName('Email from Marcus Johnson');
    expect(email).toHaveTextContent('I was charged twice for my monthly plan.');
    expect(
      within(email!).getByRole('list', { name: 'Attachments' }),
    ).toHaveTextContent('statement.pdf245.0 KB');
    expect(reply).toHaveAccessibleName('Reply from Priya Nair');
    expect(reply).toHaveTextContent('Agent');
    expect(reply).toHaveTextContent('This email has no plain-text version.');
    // The student's email has no delivery flag; the unsent reply does.
    expect(email).not.toHaveTextContent('Not sent yet');
    expect(reply).toHaveTextContent('Not sent yet');
    // Below the thread: Summarize.
    expect(
      screen.getByRole('button', { name: 'Summarize' }),
    ).toBeInTheDocument();
  });

  it('shows HTML from an email as plain text, never as markup', async () => {
    const payload = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    const [email] = ticket.messages;
    mockApiGet().mockResolvedValue(
      apiResponse({
        ...ticket,
        subject: payload,
        requesterName: payload,
        messages: [{ ...email, fromName: payload, textBody: payload }],
      }),
    );
    const { container } = renderDetail();
    await screen.findByRole('heading', { level: 1, name: payload });
    expect(screen.getByRole('article')).toHaveTextContent(payload);
    expect(container.querySelector('img, script')).toBeNull();
  });

  it('flags a reply that could not be delivered', async () => {
    const [email, reply] = ticket.messages;
    mockApiGet().mockResolvedValue(
      apiResponse({
        ...ticket,
        messages: [email, { ...reply, deliveryStatus: 'failed' }],
      }),
    );
    renderDetail();
    const [, failed] = await screen.findAllByRole('article');
    expect(failed).toHaveTextContent('Not delivered');
    expect(failed).not.toHaveTextContent('Not sent yet');
  });

  it('handles an empty thread', async () => {
    mockApiGet().mockResolvedValue(
      apiResponse({
        ...ticket,
        requesterName: null,
        assignee: null,
        messageCount: 0,
        messages: [],
        status: 'closed',
        closedAt: hoursAgo(1),
      }),
    );
    renderDetail();
    expect(await screen.findByText('No messages yet.')).toBeInTheDocument();
    // Nothing to summarize.
    expect(
      screen.queryByRole('button', { name: 'Summarize' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1 }).parentElement,
    ).toHaveTextContent(/marcus\.j@example\.net · opened 5 hours ago$/);
    expect(screen.getByText('1 hour ago')).toBeInTheDocument();
  });

  it('links back to the list the ticket was opened from', async () => {
    mockApiGet().mockResolvedValue(apiResponse(ticket));
    renderDetail();
    expect(screen.getByRole('link', { name: 'Tickets' })).toHaveAttribute(
      'href',
      '/tickets?status=resolved',
    );
  });

  it('links back to the plain list when opened directly', async () => {
    mockApiGet().mockResolvedValue(apiResponse(ticket));
    renderDetail(null);
    expect(screen.getByRole('link', { name: 'Tickets' })).toHaveAttribute(
      'href',
      '/tickets',
    );
  });

  it('shows a placeholder while loading', () => {
    mockApiGet().mockReturnValue(new Promise(() => {}));
    renderDetail();
    expect(
      screen.getByRole('status', { name: 'Loading ticket' }),
    ).toBeInTheDocument();
  });

  it('says when the ticket does not exist', async () => {
    mockApiGet().mockRejectedValue(apiErrorResponse(404));
    renderDetail(undefined, 'nope');
    expect(await screen.findByText('Ticket not found.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument();
  });

  it('offers a retry when loading fails', async () => {
    mockApiGet()
      .mockRejectedValueOnce(apiNetworkError())
      .mockResolvedValueOnce(apiResponse(ticket));
    renderDetail();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Try again' }),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: ticket.subject }),
    ).toBeInTheDocument();
  });
});
