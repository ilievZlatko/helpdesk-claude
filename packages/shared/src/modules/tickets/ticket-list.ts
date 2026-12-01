import { z } from 'zod';
import {
  ticketCategorySchema,
  ticketPrioritySchema,
  ticketStatusSchema,
} from './ticket.js';

/** Columns the ticket list sorts by. */
export const TicketSortField = {
  Subject: 'subject',
  Status: 'status',
  Priority: 'priority',
  Category: 'category',
  /** By the assignee's name. */
  Assignee: 'assignee',
  CreatedAt: 'createdAt',
  UpdatedAt: 'updatedAt',
} as const;

export type TicketSortField =
  (typeof TicketSortField)[keyof typeof TicketSortField];

export const SortOrder = { Asc: 'asc', Desc: 'desc' } as const;

export type SortOrder = (typeof SortOrder)[keyof typeof SortOrder];

/** `category` filter value for tickets that aren't classified yet. */
export const UNCLASSIFIED = 'unclassified';

/** `assignee` filter values besides a user id. */
export const AssigneeFilter = {
  /** Tickets assigned to the signed-in user. */
  Me: 'me',
  /** Tickets in the shared queue. */
  Unassigned: 'unassigned',
} as const;

export const TICKET_PAGE_SIZE_MAX = 100;
export const TICKET_PAGE_SIZE_DEFAULT = 10;
export const TICKET_SEARCH_MAX = 200;

/** `createdWithin` presets: tickets created in the last N days. */
export const CREATED_WITHIN_DAYS = [1, 7, 30, 90] as const;

/** A blank query-string value counts as absent. */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/**
 * Query string of `GET /api/tickets`. Every field is optional; the defaults
 * give the first page of all tickets, newest first.
 */
export const ticketListQuerySchema = z.object({
  /** One-based. */
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TICKET_PAGE_SIZE_MAX)
    .default(TICKET_PAGE_SIZE_DEFAULT),
  sort: z.enum(TicketSortField).default(TicketSortField.CreatedAt),
  order: z.enum(SortOrder).default(SortOrder.Desc),
  status: z.preprocess(blankToUndefined, ticketStatusSchema.optional()),
  priority: z.preprocess(blankToUndefined, ticketPrioritySchema.optional()),
  category: z.preprocess(
    blankToUndefined,
    z.union([ticketCategorySchema, z.literal(UNCLASSIFIED)]).optional(),
  ),
  /** `me`, `unassigned`, or a user id. */
  assignee: z.preprocess(
    blankToUndefined,
    z.string().trim().min(1).max(100).optional(),
  ),
  /** Tickets created in the last N days (one of `CREATED_WITHIN_DAYS`). */
  createdWithin: z.preprocess(
    blankToUndefined,
    z.coerce
      .number()
      .refine((days) =>
        (CREATED_WITHIN_DAYS as readonly number[]).includes(days),
      )
      .optional(),
  ),
  /** Matches the subject, description, requester name or requester email. */
  search: z.preprocess(
    blankToUndefined,
    z.string().trim().max(TICKET_SEARCH_MAX).optional(),
  ),
});

/** The parsed query (defaults filled in). */
export type TicketListQuery = z.infer<typeof ticketListQuerySchema>;
/** What a client may send (everything optional). */
export type TicketListQueryInput = z.input<typeof ticketListQuerySchema>;

/** Someone a ticket can be assigned to (an active user). */
export const ticketAssigneeSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
});

export type TicketAssignee = z.infer<typeof ticketAssigneeSchema>;

/** One ticket in the list. */
export const ticketListItemSchema = z.object({
  id: z.string().min(1),
  subject: z.string(),
  status: ticketStatusSchema,
  priority: ticketPrioritySchema,
  category: ticketCategorySchema.nullable(),
  requesterEmail: z.string(),
  requesterName: z.string().nullable(),
  assignee: ticketAssigneeSchema.nullable(),
  /** Messages in the thread (inbound and outbound). */
  messageCount: z.number().int().nonnegative(),
  /** ISO 8601 timestamps. */
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type TicketListItem = z.infer<typeof ticketListItemSchema>;

/** Response of `GET /api/tickets`: one page, plus the total that match. */
export const ticketListResponseSchema = z.object({
  tickets: z.array(ticketListItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});

export type TicketListResponse = z.infer<typeof ticketListResponseSchema>;

/** Response of `GET /api/tickets/assignees`, sorted by name. */
export const ticketAssigneesResponseSchema = z.object({
  assignees: z.array(ticketAssigneeSchema),
});

export type TicketAssigneesResponse = z.infer<
  typeof ticketAssigneesResponseSchema
>;
