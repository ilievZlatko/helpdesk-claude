import type { ComponentProps } from 'react';
import { Link, useLocation } from 'react-router';

/** What a link to a ticket remembers about the list it came from. */
type TicketLinkState = { listSearch?: string };

/** The ticket detail page's path. */
export function ticketPath(id: string): string {
  return `/tickets/${encodeURIComponent(id)}`;
}

/**
 * Where "Back to tickets" goes from a ticket: the list with the filters,
 * sorting and page it was opened from, or the plain list.
 */
export function ticketListPath(state: unknown): string {
  const search = (state as TicketLinkState | null)?.listSearch;
  return typeof search === 'string' && search.startsWith('?')
    ? `/tickets${search}`
    : '/tickets';
}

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
