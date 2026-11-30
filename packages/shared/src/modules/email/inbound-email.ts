import { z } from 'zod';

/** What the inbound email webhook did with an email. */
export const InboundEmailOutcome = {
  /** A new ticket was opened. */
  Created: 'created',
  /** The email was a reply and was added to an existing ticket. */
  Appended: 'appended',
  /** The email was already stored (same Message-ID); nothing changed. */
  Duplicate: 'duplicate',
  /** An auto-reply (out-of-office, bulk mail, …); not stored. */
  Ignored: 'ignored',
} as const;

export type InboundEmailOutcome =
  (typeof InboundEmailOutcome)[keyof typeof InboundEmailOutcome];

/** Response of `POST /api/webhooks/email/inbound`. */
export const inboundEmailResponseSchema = z.object({
  outcome: z.enum(InboundEmailOutcome),
  /** The ticket the email belongs to; null when it was ignored. */
  ticketId: z.string().min(1).nullable(),
});

export type InboundEmailResponse = z.infer<typeof inboundEmailResponseSchema>;
