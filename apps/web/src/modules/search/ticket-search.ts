import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { defaultTicketListQuery } from '@/modules/tickets/ticket-list-params';
import { fetchTickets, ticketsQueryKey } from '@/modules/tickets/tickets-api';

/** Shortest search term that searches (one letter matches too much). */
export const SEARCH_MIN_LENGTH = 2;

/** How many tickets the search menu shows. */
export const SEARCH_RESULT_LIMIT = 6;

/** The list page with every ticket matching `term`. */
export function ticketSearchPath(term: string): string {
  return `/tickets?${new URLSearchParams({ search: term })}`;
}

/**
 * The first tickets matching `term` (subject, requester name or email),
 * newest first, and how many match in all. Off for shorter terms than
 * `SEARCH_MIN_LENGTH`; while a new term loads, the last results stay.
 */
export function useTicketSearch(term: string) {
  return useQuery({
    queryKey: [...ticketsQueryKey, 'search', term],
    queryFn: () =>
      fetchTickets({
        ...defaultTicketListQuery,
        search: term,
        pageSize: SEARCH_RESULT_LIMIT,
      }),
    enabled: term.length >= SEARCH_MIN_LENGTH,
    placeholderData: keepPreviousData,
  });
}
