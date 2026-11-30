import { z } from 'zod';

// Postmark's inbound webhook payload (the fields we use):
// https://postmarkapp.com/developer/webhooks/inbound-webhook
// It is a provider format, not part of our API, so it lives here rather than
// in @helpdesk/shared. Unknown fields are dropped.

const addressSchema = z.object({
  Email: z.string().trim().min(1),
  Name: z.string().optional(),
});

export const postmarkInboundSchema = z.object({
  /** Postmark's own id for this inbound message (a UUID), not the RFC Message-ID. */
  MessageID: z.string().min(1),
  FromFull: addressSchema,
  Subject: z.string().default(''),
  /** The sender's Date header; its format depends on the sending server. */
  Date: z.string().optional(),
  TextBody: z.string().optional(),
  HtmlBody: z.string().optional(),
  Headers: z
    .array(z.object({ Name: z.string(), Value: z.string() }))
    .default([]),
  Attachments: z
    .array(
      z.object({
        Name: z.string(),
        ContentType: z.string(),
        ContentLength: z.number().nonnegative(),
      }),
    )
    .default([]),
});

export type PostmarkInbound = z.infer<typeof postmarkInboundSchema>;
