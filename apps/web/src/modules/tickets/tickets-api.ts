import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ticketAssigneesResponseSchema,
  ticketDetailSchema,
  ticketListResponseSchema,
  ticketReplyPolishResponseSchema,
  ticketSummarySchema,
  type TicketAssignee,
  type TicketDetail,
  type TicketListQuery,
  type TicketListResponse,
  type TicketReplyInput,
  type TicketReplyPolishInput,
  type TicketSummary,
  type TicketUpdateInput,
} from '@helpdesk/shared';
import { getJson, patchJson, postJson } from '@/lib/api';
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

/** The query key of one ticket's detail. */
export function ticketQueryKey(id: string) {
  return [...ticketsQueryKey, 'detail', id] as const;
}

/** `GET /api/tickets/:id`: one ticket with its email thread. */
export function fetchTicket(id: string): Promise<TicketDetail> {
  return getJson(`/api/tickets/${encodeURIComponent(id)}`, ticketDetailSchema);
}

/** One ticket with its thread (the ticket detail page). */
export function useTicket(id: string) {
  return useQuery({
    queryKey: ticketQueryKey(id),
    queryFn: () => fetchTicket(id),
  });
}

/**
 * `PATCH /api/tickets/:id`: changes the ticket's assignee, status and/or
 * category and returns it. Rejects with `HttpError` 400 for a user who can't
 * be assigned, 404 for an unknown ticket and 409 for a status change that
 * isn't allowed.
 */
export function updateTicket(
  id: string,
  input: TicketUpdateInput,
): Promise<TicketDetail> {
  return patchJson(
    `/api/tickets/${encodeURIComponent(id)}`,
    input,
    ticketDetailSchema,
  );
}

/**
 * Updates a ticket: shows the answer on its page right away, then refetches
 * the ticket list and the dashboard. After a failure it refetches the ticket.
 */
export function useUpdateTicket(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TicketUpdateInput) => updateTicket(id, input),
    onSuccess: (ticket) => {
      queryClient.setQueryData(ticketQueryKey(id), ticket);
      void queryClient.invalidateQueries({
        queryKey: [...ticketsQueryKey, 'list'],
      });
      // The dashboard's counts by status and category, unassigned queue and
      // team workload (dashboard module).
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    // It may have changed meanwhile (e.g. closed by someone else): show that.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ticketQueryKey(id) }),
  });
}

/**
 * `POST /api/tickets/:id/replies`: adds the signed-in agent's reply to the
 * thread and returns the ticket. Rejects with `HttpError` 400 for a blank or
 * too long reply, 404 for an unknown ticket and 409 for a closed one.
 */
export function replyToTicket(
  id: string,
  input: TicketReplyInput,
): Promise<TicketDetail> {
  return postJson(
    `/api/tickets/${encodeURIComponent(id)}/replies`,
    input,
    ticketDetailSchema,
  );
}

/**
 * Replies to a ticket: shows the reply in the thread right away (the answer
 * is the updated ticket), then refetches the list and the dashboard (a reply
 * can assign the ticket). After a failure it refetches the ticket.
 */
export function useReplyToTicket(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TicketReplyInput) => replyToTicket(id, input),
    onSuccess: (ticket) => {
      queryClient.setQueryData(ticketQueryKey(id), ticket);
      void queryClient.invalidateQueries({
        queryKey: [...ticketsQueryKey, 'list'],
      });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ticketQueryKey(id) }),
  });
}

/**
 * `POST /api/tickets/:id/replies/polish`: the draft rewritten by AI into a
 * polite, professional email signed by the signed-in agent; nothing is saved.
 * Rejects with `HttpError` 400 for a blank or too long draft, 404 for an
 * unknown ticket, 502 when the AI fails and 503 when it isn't set up.
 */
export async function polishReply(
  id: string,
  input: TicketReplyPolishInput,
): Promise<string> {
  return (
    await postJson(
      `/api/tickets/${encodeURIComponent(id)}/replies/polish`,
      input,
      ticketReplyPolishResponseSchema,
    )
  ).body;
}

/** Improves a draft reply to ticket `id` with AI. */
export function usePolishReply(id: string) {
  return useMutation({
    mutationFn: (input: TicketReplyPolishInput) => polishReply(id, input),
  });
}

/**
 * `POST /api/tickets/:id/summary`: a fresh AI summary of the ticket and its
 * thread; nothing is saved. Rejects with `HttpError` 404 for an unknown
 * ticket, 502 when the AI fails and 503 when it isn't set up.
 */
export function summarizeTicket(id: string): Promise<TicketSummary> {
  return postJson(
    `/api/tickets/${encodeURIComponent(id)}/summary`,
    {},
    ticketSummarySchema,
  );
}

/** Summarizes ticket `id` with AI, anew on each call. */
export function useSummarizeTicket(id: string) {
  return useMutation({ mutationFn: () => summarizeTicket(id) });
}
