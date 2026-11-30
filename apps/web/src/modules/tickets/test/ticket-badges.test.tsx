import { render, screen } from '@testing-library/react';
import { TicketCategory, TicketPriority, TicketStatus } from '@helpdesk/shared';
import {
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketStatusBadge,
} from '../ticket-badges';
import { categoryFilterLabel } from '../ticket-labels';

describe('ticket badges', () => {
  it.each([
    [TicketStatus.Open, 'Open'],
    [TicketStatus.Resolved, 'Resolved'],
    [TicketStatus.Closed, 'Closed'],
  ])('labels status %s', (status, label) => {
    render(<TicketStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it.each([
    [TicketPriority.Urgent, 'Urgent'],
    [TicketPriority.High, 'High'],
    [TicketPriority.Normal, 'Normal'],
    [TicketPriority.Low, 'Low'],
  ])('labels priority %s', (priority, label) => {
    render(<TicketPriorityBadge priority={priority} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('labels the category, or Unclassified', () => {
    render(
      <>
        <TicketCategoryBadge category={TicketCategory.RefundRequest} />
        <TicketCategoryBadge category={null} />
      </>,
    );
    expect(screen.getByText('Refund request')).toBeInTheDocument();
    expect(screen.getByText('Unclassified')).toBeInTheDocument();
  });

  it('labels the category filter values', () => {
    expect(categoryFilterLabel('unclassified')).toBe('Unclassified');
    expect(categoryFilterLabel(TicketCategory.GeneralQuestion)).toBe(
      'General question',
    );
  });
});
