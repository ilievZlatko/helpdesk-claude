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
