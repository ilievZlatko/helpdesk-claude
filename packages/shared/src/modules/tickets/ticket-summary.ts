import { z } from 'zod';

/** Most key points a ticket summary lists. */
export const TICKET_SUMMARY_POINTS_MAX = 5;

/**
 * Response of `POST /api/tickets/:id/summary`: an AI summary of the ticket
 * and its thread, made fresh on each request (nothing is saved).
 */
export const ticketSummarySchema = z.object({
  /** Two or three sentences: who, what they need, where things stand. */
  summary: z.string().min(1),
  /** Short facts an agent needs (dates, amounts, errors, what was tried). */
  keyPoints: z.array(z.string().min(1)).max(TICKET_SUMMARY_POINTS_MAX),
  /** The most useful next action for the agent; null when none is needed. */
  nextStep: z.string().min(1).nullable(),
  /** ISO 8601: when the summary was made. */
  generatedAt: z.iso.datetime(),
});

export type TicketSummary = z.infer<typeof ticketSummarySchema>;
