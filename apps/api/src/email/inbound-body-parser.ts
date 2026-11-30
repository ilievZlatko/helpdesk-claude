import type { IncomingMessage } from 'node:http';
import express, { type RequestHandler } from 'express';

/** The inbound email webhook, with the global `/api` prefix. */
export const INBOUND_EMAIL_WEBHOOK_PATH = '/api/webhooks/email/inbound';

/**
 * Largest inbound webhook body accepted. Postmark allows 35 MB of attachments,
 * sent base64-encoded (a third larger) along with the text and HTML bodies.
 * Every other route keeps the default limit (100 KB).
 */
export const INBOUND_EMAIL_BODY_LIMIT = '50mb';

function isInboundWebhook(req: IncomingMessage): boolean {
  const url =
    (req as IncomingMessage & { originalUrl?: string }).originalUrl ?? req.url;
  return url?.split('?')[0] === INBOUND_EMAIL_WEBHOOK_PATH;
}

/** `application/json` or a `+json` type, like body-parser's default. */
const JSON_CONTENT_TYPE = /^application\/(?:[\w.-]+\+)?json\s*(?:;|$)/i;

/**
 * The `type` matcher for the app-wide JSON parser (AuthModule's): JSON on
 * every route except the inbound webhook, which `inboundEmailJsonParser`
 * parses with a larger limit.
 */
export function isJsonOutsideInboundWebhook(req: IncomingMessage): boolean {
  return (
    !isInboundWebhook(req) &&
    JSON_CONTENT_TYPE.test(req.headers['content-type'] ?? '')
  );
}

/** JSON parser for the inbound email webhook. */
export const inboundEmailJsonParser: RequestHandler = express.json({
  limit: INBOUND_EMAIL_BODY_LIMIT,
});
