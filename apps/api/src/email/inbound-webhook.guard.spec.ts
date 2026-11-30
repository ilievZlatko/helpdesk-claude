import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import {
  InboundWebhookGuard,
  parseBasicAuth,
} from './inbound-webhook.guard.js';

function basic(user: string, password: string): string {
  return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
}

function guard(config: Partial<Env>) {
  return new InboundWebhookGuard({
    get: (key: keyof Env) => config[key],
  } as unknown as ConfigService<Env, true>);
}

function context(authorization?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization } }),
    }),
  } as unknown as ExecutionContext;
}

const configured = {
  INBOUND_EMAIL_WEBHOOK_USER: 'postmark',
  INBOUND_EMAIL_WEBHOOK_PASSWORD: 'a-long-webhook-password',
};

describe('parseBasicAuth', () => {
  it('decodes the credentials', () => {
    expect(parseBasicAuth(basic('postmark', 'pa:ss'))).toEqual({
      user: 'postmark',
      password: 'pa:ss',
    });
  });

  it.each([
    ['no header', undefined],
    ['another scheme', 'Bearer abc'],
    ['no colon', `Basic ${Buffer.from('postmark').toString('base64')}`],
  ])('rejects %s', (_, header) => {
    expect(parseBasicAuth(header)).toBeNull();
  });
});

describe('InboundWebhookGuard', () => {
  it('allows the configured credentials', () => {
    expect(
      guard(configured).canActivate(
        context(basic('postmark', 'a-long-webhook-password')),
      ),
    ).toBe(true);
  });

  it.each([
    ['no credentials', undefined],
    ['a wrong password', basic('postmark', 'wrong')],
    ['a wrong user', basic('someone', 'a-long-webhook-password')],
  ])('rejects %s', (_, header) => {
    expect(() => guard(configured).canActivate(context(header))).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects everything while the credentials are not configured', () => {
    expect(() =>
      guard({}).canActivate(context(basic('postmark', 'anything'))),
    ).toThrow(UnauthorizedException);
  });
});
