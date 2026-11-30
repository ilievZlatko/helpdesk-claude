import {
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UNCLASSIFIED,
} from '@helpdesk/shared';

export const ticketStatusLabels: Record<TicketStatus, string> = {
  [TicketStatus.Open]: 'Open',
  [TicketStatus.Resolved]: 'Resolved',
  [TicketStatus.Closed]: 'Closed',
};

export const ticketPriorityLabels: Record<TicketPriority, string> = {
  [TicketPriority.Low]: 'Low',
  [TicketPriority.Normal]: 'Normal',
  [TicketPriority.High]: 'High',
  [TicketPriority.Urgent]: 'Urgent',
};

export const ticketCategoryLabels: Record<TicketCategory, string> = {
  [TicketCategory.GeneralQuestion]: 'General question',
  [TicketCategory.TechnicalQuestion]: 'Technical question',
  [TicketCategory.RefundRequest]: 'Refund request',
};

/** Label for a ticket the AI hasn't classified yet. */
export const unclassifiedLabel = 'Unclassified';

/** Category filter label, including the "unclassified" filter value. */
export function categoryFilterLabel(
  value: TicketCategory | typeof UNCLASSIFIED,
): string {
  return value === UNCLASSIFIED
    ? unclassifiedLabel
    : ticketCategoryLabels[value];
}
