import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';

/**
 * Security headers on every API response (helmet). The API only answers with
 * JSON, so its Content-Security-Policy allows nothing: if a response were ever
 * opened as a page, no script, style or frame in it could run. The web app's
 * own policy is in `apps/web/security-headers.ts`.
 */
export function useSecurityHeaders(app: INestApplication): void {
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      xFrameOptions: { action: 'deny' },
    }),
  );
}
