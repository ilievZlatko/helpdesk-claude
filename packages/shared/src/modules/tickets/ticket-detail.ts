import { z } from 'zod';
import { messageDirectionSchema } from './ticket.js';
import { ticketAssigneeSchema, ticketListItemSchema } from './ticket-list.js';

/**
 * Longest ticket subject (the title), in characters. Longer email subjects
 * are cut to fit; the email itself keeps the full subject.
 */
export const TICKET_SUBJECT_MAX = 200;

/**
 * Longest ticket description, in characters: the details of the request. A
 * ticket from email takes the email's text; the message keeps all of it.
 */
export const TICKET_DESCRIPTION_MAX = 20_000;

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
  fromEmail: z.string(),
  fromName: z.string().nullable(),
  subject: z.string(),
  /** The plain-text body; null when the email had only HTML. */
  textBody: z.string().nullable(),
  attachments: z.array(messageAttachmentSchema),
  /** The agent who wrote an outbound message. */
  author: ticketAssigneeSchema.nullable(),
  /** ISO 8601: when the email was sent (or received, if unknown). */
  sentAt: z.iso.datetime(),
});

export type TicketMessage = z.infer<typeof ticketMessageSchema>;

/** Response of `GET /api/tickets/:id`: the ticket and its thread. */
export const ticketDetailSchema = ticketListItemSchema.extend({
  description: z.string(),
  /** ISO 8601; null unless resolved / closed. */
  resolvedAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
  /** Oldest first. */
  messages: z.array(ticketMessageSchema),
});

export type TicketDetail = z.infer<typeof ticketDetailSchema>;
