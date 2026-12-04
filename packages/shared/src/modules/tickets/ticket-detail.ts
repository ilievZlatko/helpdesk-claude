import { z } from 'zod';
import {
  messageDeliveryStatusSchema,
  messageDirectionSchema,
  messageSenderTypeSchema,
  ticketCategorySchema,
  ticketStatusSchema,
  TicketStatus,
} from './ticket.js';
import { ticketAssigneeSchema, ticketListItemSchema } from './ticket-list.js';

/**
 * Longest ticket subject (the title), in characters. Longer email subjects
 * are cut to fit; the email itself keeps the full subject.
 */
export const TICKET_SUBJECT_MAX = 200;

/**
 * `text` cut to at most `max` characters, ending in "…" when it was cut.
 * Whitespace at the ends is removed first.
 */
export function truncateText(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

/** The `:id` of `/api/tickets/:id`. */
export const ticketIdSchema = z.string().trim().min(1).max(100);

/** An attachment's metadata (its content isn't stored). */
export const messageAttachmentSchema = z.object({
  name: z.string(),
  contentType: z.string(),
  /** Bytes. */
  size: z.number().int().nonnegative(),
});

export type MessageAttachment = z.infer<typeof messageAttachmentSchema>;

/** One email in a ticket's thread. */
export const ticketMessageSchema = z.object({
  id: z.string().min(1),
  /** inbound: from the student; outbound: an agent's reply. */
  direction: messageDirectionSchema,
  /** Who wrote it: the customer or an agent. */
  senderType: messageSenderTypeSchema,
  fromEmail: z.string(),
  fromName: z.string().nullable(),
  subject: z.string(),
  /** The plain-text body; null when the email had only HTML. */
  textBody: z.string().nullable(),
  attachments: z.array(messageAttachmentSchema),
  /** The agent who wrote an outbound message. */
  author: ticketAssigneeSchema.nullable(),
  /** For an outbound message: whether it reached the student; null inbound. */
  deliveryStatus: messageDeliveryStatusSchema.nullable(),
  /** ISO 8601: when the email was sent (or received, if unknown). */
  sentAt: z.iso.datetime(),
});

export type TicketMessage = z.infer<typeof ticketMessageSchema>;

/** Response of `GET /api/tickets/:id`: the ticket and its thread. */
export const ticketDetailSchema = ticketListItemSchema.extend({
  /** ISO 8601; null unless resolved / closed. */
  resolvedAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
  /** Oldest first. */
  messages: z.array(ticketMessageSchema),
});

export type TicketDetail = z.infer<typeof ticketDetailSchema>;

/**
 * The statuses an agent can move a ticket to, from each status: open →
 * resolved → closed, or open → closed directly (e.g. spam). A resolved ticket
 * can be reopened (as a student's reply does); closed is final.
 */
export const TICKET_STATUS_TRANSITIONS: Record<
  TicketStatus,
  readonly TicketStatus[]
> = {
  [TicketStatus.Open]: [TicketStatus.Resolved, TicketStatus.Closed],
  [TicketStatus.Resolved]: [TicketStatus.Open, TicketStatus.Closed],
  [TicketStatus.Closed]: [],
};

/** Whether an agent may move a ticket from `from` to `to`. */
export function canChangeStatus(from: TicketStatus, to: TicketStatus): boolean {
  return TICKET_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * Body of `PATCH /api/tickets/:id`: the fields to change, at least one.
 * Answers with the updated `TicketDetail`.
 */
export const ticketUpdateSchema = z
  .object({
    /** An active user's id, or `null` for the shared queue. */
    assigneeId: z.string().trim().min(1).max(100).nullable().optional(),
    /** Must follow `TICKET_STATUS_TRANSITIONS` (else 409). */
    status: ticketStatusSchema.optional(),
    /** A category; a ticket can't go back to unclassified. */
    category: ticketCategorySchema.optional(),
  })
  .refine(
    (input) => Object.values(input).some((value) => value !== undefined),
    { message: 'Nothing to update' },
  );

export type TicketUpdateInput = z.infer<typeof ticketUpdateSchema>;

/** Longest reply an agent can write, in characters. */
export const TICKET_REPLY_MAX = 10_000;

/**
 * Body of `POST /api/tickets/:id/replies`: the reply's text (trimmed, not
 * blank). Answers 201 with the updated `TicketDetail`.
 */
export const ticketReplySchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write a reply first.')
    .max(
      TICKET_REPLY_MAX,
      `Keep the reply under ${TICKET_REPLY_MAX} characters.`,
    ),
});

export type TicketReplyFormValues = z.input<typeof ticketReplySchema>;
export type TicketReplyInput = z.infer<typeof ticketReplySchema>;

/**
 * Body of `POST /api/tickets/:id/replies/polish`: a draft reply for the AI to
 * improve (same rules as a reply). Answers with `ticketReplyPolishResponseSchema`.
 */
export const ticketReplyPolishSchema = ticketReplySchema;

export type TicketReplyPolishInput = z.infer<typeof ticketReplyPolishSchema>;

/** Response of `POST /api/tickets/:id/replies/polish`: the improved draft. */
export const ticketReplyPolishResponseSchema = z.object({
  body: z.string().min(1).max(TICKET_REPLY_MAX),
});

export type TicketReplyPolishResponse = z.infer<
  typeof ticketReplyPolishResponseSchema
>;
