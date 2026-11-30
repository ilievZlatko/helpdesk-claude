import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Env } from '../config/env.js';

/** Compares two strings in constant time (hashing first evens out lengths). */
function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** The username and password of an `Authorization: Basic …` header. */
export function parseBasicAuth(
  header: string | undefined,
): { user: string; password: string } | null {
  const match = /^Basic\s+(\S+)$/i.exec(header ?? '');
  if (!match) return null;
  const decoded = Buffer.from(match[1]!, 'base64').toString('utf8');
  const separator = decoded.indexOf(':');
  if (separator < 0) return null;
  return {
    user: decoded.slice(0, separator),
    password: decoded.slice(separator + 1),
  };
}

/**
 * Lets a request through only with the HTTP Basic credentials configured in
 * INBOUND_EMAIL_WEBHOOK_USER / INBOUND_EMAIL_WEBHOOK_PASSWORD (Postmark has no
 * webhook signatures; it sends the credentials embedded in the webhook URL).
 * Rejects everything while they are unset.
 *
 * Responds 401 rather than 403: Postmark stops retrying on 403, and retries
 * give us time to fix wrong credentials without losing email.
 */
@Injectable()
export class InboundWebhookGuard implements CanActivate {
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const user = this.config.get('INBOUND_EMAIL_WEBHOOK_USER', { infer: true });
    const password = this.config.get('INBOUND_EMAIL_WEBHOOK_PASSWORD', {
      infer: true,
    });
    const request = context.switchToHttp().getRequest<Request>();
    const given = parseBasicAuth(request.headers.authorization);

    if (!user || !password || !given) throw new UnauthorizedException();
    // Both comparisons always run, so timing doesn't reveal which one failed.
    const userMatches = safeEqual(given.user, user);
    const passwordMatches = safeEqual(given.password, password);
    if (!userMatches || !passwordMatches) throw new UnauthorizedException();
    return true;
  }
}
