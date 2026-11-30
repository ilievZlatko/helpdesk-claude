import type { PostmarkInbound } from './postmark-inbound.schema.js';

export interface EmailHeader {
  name: string;
  value: string;
}

export interface AttachmentMetadata {
  name: string;
  contentType: string;
  /** Size in bytes. */
  size: number;
}

/** An inbound email, independent of the provider's payload format. */
export interface InboundEmail {
  /** RFC 5322 Message-ID, with angle brackets. */
  messageId: string;
  inReplyTo: string | null;
  /** Message-IDs of earlier messages in the thread, oldest first. */
  references: string[];
  /** Lowercased. */
  fromEmail: string;
  fromName: string | null;
  subject: string;
  textBody: string | null;
  htmlBody: string | null;
  headers: EmailHeader[];
  attachments: AttachmentMetadata[];
  sentAt: Date | null;
  /** Out-of-office replies, bounces, bulk mail: not worth a ticket. */
  isAutomated: boolean;
}

/** Subject stored for an email that has none. */
export const NO_SUBJECT = '(no subject)';

/** The `<…>` message ids in a Message-ID / In-Reply-To / References value. */
export function parseMessageIds(value: string | undefined): string[] {
  return value?.match(/<[^<>\s]+>/g) ?? [];
}

function header(headers: EmailHeader[], name: string): string | undefined {
  const lower = name.toLowerCase();
  return headers.find((h) => h.name.toLowerCase() === lower)?.value;
}

/** Senders that only ever send bounces and delivery reports. */
const SYSTEM_SENDERS = /^(mailer-daemon|postmaster)@/i;

/**
 * Whether an email was sent by a machine rather than a person, following
 * RFC 3834 (`Auto-Submitted`) and the common non-standard headers
 * (out-of-office replies, bulk and list mail, bounces).
 */
export function isAutomatedEmail(
  headers: EmailHeader[],
  fromEmail: string,
): boolean {
  const autoSubmitted = header(headers, 'Auto-Submitted')?.trim().toLowerCase();
  if (autoSubmitted && autoSubmitted !== 'no') return true;
  if (header(headers, 'X-Autoreply') || header(headers, 'X-Autorespond')) {
    return true;
  }
  const precedence = header(headers, 'Precedence')?.trim().toLowerCase();
  if (
    precedence &&
    ['auto_reply', 'bulk', 'junk', 'list'].includes(precedence)
  ) {
    return true;
  }
  return SYSTEM_SENDERS.test(fromEmail);
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Turns Postmark's inbound payload into an `InboundEmail`. */
export function fromPostmark(payload: PostmarkInbound): InboundEmail {
  const headers = payload.Headers.map(({ Name, Value }) => ({
    name: Name,
    value: Value,
  }));
  const fromEmail = payload.FromFull.Email.toLowerCase();

  // Postmark doesn't promise a Message-ID header. Its own id is stable across
  // webhook retries, so it still lets us store a redelivered email once.
  const messageId =
    parseMessageIds(header(headers, 'Message-ID'))[0] ??
    `<${payload.MessageID}@inbound.postmarkapp.com>`;

  return {
    messageId,
    inReplyTo: parseMessageIds(header(headers, 'In-Reply-To'))[0] ?? null,
    references: parseMessageIds(header(headers, 'References')),
    fromEmail,
    fromName: payload.FromFull.Name?.trim() || null,
    subject: payload.Subject.trim() || NO_SUBJECT,
    textBody: payload.TextBody || null,
    htmlBody: payload.HtmlBody || null,
    headers,
    attachments: payload.Attachments.map((a) => ({
      name: a.Name,
      contentType: a.ContentType,
      size: a.ContentLength,
    })),
    sentAt: parseDate(payload.Date),
    isAutomated: isAutomatedEmail(headers, fromEmail),
  };
}
