import { render, screen } from '@testing-library/react';
import type { TicketListItem } from '@helpdesk/shared';
import { MemoryRouter } from 'react-router';
import { TicketCard } from '../components/ticket-card';

const ticket: TicketListItem = {
  id: 't_1',
  subject: 'Charged twice for my subscription',
  status: 'open',
  priority: 'high',
  category: 'refund_request',
  requesterEmail: 'marcus.j@example.net',
  requesterName: 'Marcus Johnson',
  assignee: { id: 'u_priya', name: 'Priya Nair' },
  messageCount: 3,
  createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
  updatedAt: new Date().toISOString(),
};

function renderCard(card: TicketListItem) {
  return render(
    <MemoryRouter initialEntries={['/tickets?status=open']}>
      <TicketCard ticket={card} />
    </MemoryRouter>,
  );
}

describe('TicketCard', () => {
  it('shows the ticket at a glance', () => {
    renderCard(ticket);
    const card = screen.getByRole('article', { name: ticket.subject });
    expect(card).toHaveTextContent('Open');
    expect(card).toHaveTextContent('High');
    expect(card).toHaveTextContent('Refund request');
    expect(card).toHaveTextContent('Marcus Johnson <marcus.j@example.net>');
    expect(card).toHaveTextContent('Priya Nair');
    expect(card).toHaveTextContent('3 messages');
    expect(card).toHaveTextContent('5 hours ago');
  });

  it('handles a ticket without requester name or assignee', () => {
    renderCard({
      ...ticket,
      requesterName: null,
      assignee: null,
      category: null,
      messageCount: 1,
    });
    const card = screen.getByRole('article');
    expect(card).toHaveTextContent('marcus.j@example.net');
    expect(card).not.toHaveTextContent('<');
    expect(card).toHaveTextContent('Unassigned');
    expect(card).toHaveTextContent('Unclassified');
    expect(card).toHaveTextContent('1 message');
  });

  it("links the subject to the ticket's page", () => {
    renderCard(ticket);
    expect(screen.getByRole('link', { name: ticket.subject })).toHaveAttribute(
      'href',
      '/tickets/t_1',
    );
  });
});
