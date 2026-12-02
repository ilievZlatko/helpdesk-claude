import { z } from 'zod';

// Const objects rather than TS enums, so the values are the plain strings the
// database stores. Each must match its Prisma enum in
// apps/api/prisma/schema.prisma (tests in apps/api check this).

/** open → resolved → closed. A student reply reopens a resolved ticket. */
export const TicketStatus = {
  Open: 'open',
  Resolved: 'resolved',
  Closed: 'closed',
} as const;

export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];

export const ticketStatusSchema = z.enum(TicketStatus);

export const TicketCategory = {
  GeneralQuestion: 'general_question',
  TechnicalQuestion: 'technical_question',
  RefundRequest: 'refund_request',
} as const;

export type TicketCategory =
  (typeof TicketCategory)[keyof typeof TicketCategory];

export const ticketCategorySchema = z.enum(TicketCategory);

/**
 * How soon a ticket needs attention, lowest to highest. New tickets are
 * `normal`.
 */
export const TicketPriority = {
  Low: 'low',
  Normal: 'normal',
  High: 'high',
  Urgent: 'urgent',
} as const;

export type TicketPriority =
  (typeof TicketPriority)[keyof typeof TicketPriority];

export const ticketPrioritySchema = z.enum(TicketPriority);

/** inbound: an email from the student; outbound: an agent's reply. */
export const MessageDirection = {
  Inbound: 'inbound',
  Outbound: 'outbound',
} as const;

export type MessageDirection =
  (typeof MessageDirection)[keyof typeof MessageDirection];

export const messageDirectionSchema = z.enum(MessageDirection);

/**
 * Who wrote a message: the `customer` (the student who opened the ticket) or
 * an `agent`. Unlike `direction`, this stays right when replies go out
 * without an agent writing them (e.g. AI auto-replies, later).
 */
export const MessageSenderType = {
  Customer: 'customer',
  Agent: 'agent',
} as const;

export type MessageSenderType =
  (typeof MessageSenderType)[keyof typeof MessageSenderType];

export const messageSenderTypeSchema = z.enum(MessageSenderType);

/**
 * Whether an agent's reply has reached the student: `pending` until the email
 * is sent, then `sent` or `failed`. Inbound messages have none.
 */
export const MessageDeliveryStatus = {
  Pending: 'pending',
  Sent: 'sent',
  Failed: 'failed',
} as const;

export type MessageDeliveryStatus =
  (typeof MessageDeliveryStatus)[keyof typeof MessageDeliveryStatus];

export const messageDeliveryStatusSchema = z.enum(MessageDeliveryStatus);
