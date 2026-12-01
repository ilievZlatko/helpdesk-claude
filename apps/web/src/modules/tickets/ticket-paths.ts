// Paths of the ticket pages, and what a link to a ticket carries.

/** What a link to a ticket remembers about the list it came from. */
export type TicketLinkState = { listSearch?: string };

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
