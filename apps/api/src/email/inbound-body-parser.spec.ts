import type { IncomingMessage } from 'node:http';
import {
  INBOUND_EMAIL_WEBHOOK_PATH,
  isJsonOutsideInboundWebhook,
} from './inbound-body-parser.js';

function req(
  url: string,
  contentType?: string,
  originalUrl?: string,
): IncomingMessage {
  return {
    url,
    originalUrl,
    headers: contentType ? { 'content-type': contentType } : {},
  } as unknown as IncomingMessage;
}

describe('isJsonOutsideInboundWebhook', () => {
  it.each([
    'application/json',
    'application/json; charset=utf-8',
    'application/merge-patch+json',
  ])('matches %s on other routes', (type) => {
    expect(isJsonOutsideInboundWebhook(req('/api/users', type))).toBe(true);
  });

  it('ignores other content types', () => {
    expect(isJsonOutsideInboundWebhook(req('/api/users', 'text/plain'))).toBe(
      false,
    );
    expect(isJsonOutsideInboundWebhook(req('/api/users'))).toBe(false);
    expect(
      isJsonOutsideInboundWebhook(req('/api/users', 'application/jsonx')),
    ).toBe(false);
  });

  it('skips the inbound webhook, with or without a query string', () => {
    const json = 'application/json';
    expect(
      isJsonOutsideInboundWebhook(req(INBOUND_EMAIL_WEBHOOK_PATH, json)),
    ).toBe(false);
    expect(
      isJsonOutsideInboundWebhook(
        req('/inbound', json, `${INBOUND_EMAIL_WEBHOOK_PATH}?x=1`),
      ),
    ).toBe(false);
  });
});
