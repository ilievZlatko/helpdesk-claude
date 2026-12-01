import type { ComponentProps } from 'react';
import { Link, useLocation } from 'react-router';
import { ticketPath, type TicketLinkState } from './ticket-paths';

type TicketLinkProps = Omit<ComponentProps<typeof Link>, 'to' | 'state'> & {
  ticketId: string;
};

/**
 * A link to a ticket's page that remembers the list's query string, so the
 * page can link back to the same view.
 */
export function TicketLink({ ticketId, ...props }: TicketLinkProps) {
  const { search } = useLocation();
  const state: TicketLinkState = { listSearch: search };
  return <Link to={ticketPath(ticketId)} state={state} {...props} />;
}
