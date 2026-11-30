import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ticketAssigneesResponseSchema,
  ticketListResponseSchema,
  type TicketAssignee,
  type TicketListQuery,
  type TicketListResponse,
} from '@helpdesk/shared';
import { getJson } from '@/lib/api';
import { ticketListSearchParams } from './ticket-list-params';

/** Query keys for tickets; invalidate `ticketsQueryKey` after changing one. */
export const ticketsQueryKey = ['tickets'] as const;

/** `GET /api/tickets`: one page of tickets for `query`. */
export function fetchTickets(
  query: TicketListQuery,
): Promise<TicketListResponse> {
  const params = ticketListSearchParams(query).toString();
  return getJson(
    params ? `/api/tickets?${params}` : '/api/tickets',
    ticketListResponseSchema,
  );
}

/**
 * A page of tickets. While the next page or filter loads, the previous
 * results stay on screen (`isPlaceholderData`) instead of a skeleton.
 */
export function useTickets(query: TicketListQuery) {
  return useQuery({
    queryKey: [...ticketsQueryKey, 'list', query],
    queryFn: () => fetchTickets(query),
    placeholderData: keepPreviousData,
  });
}

/** `GET /api/tickets/assignees`: everyone a ticket can be assigned to. */
export async function fetchTicketAssignees(): Promise<TicketAssignee[]> {
  return (
    await getJson('/api/tickets/assignees', ticketAssigneesResponseSchema)
  ).assignees;
}

/** The people tickets can be assigned to (for the assignee filter). */
export function useTicketAssignees() {
  return useQuery({
    queryKey: [...ticketsQueryKey, 'assignees'],
    queryFn: fetchTicketAssignees,
    // Changes rarely; no need to refetch on every visit.
    staleTime: 5 * 60 * 1000,
  });
}
