import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { API_DOCS_PATH } from './api-docs.js';

/** Swagger UI's pages and files (served outside production only). */
const DOCS_PREFIX = `/api/${API_DOCS_PATH}`;

/** Whether `path` is one of Swagger UI's pages or files. */
export function isApiDocsPath(path: string): boolean {
  return path === DOCS_PREFIX || path.startsWith(`${DOCS_PREFIX}/`);
}

/**
 * Security headers on every API response (helmet). The API only answers with
 * JSON, so its Content-Security-Policy allows nothing: if a response were ever
 * opened as a page, no script, style or frame in it could run. The web app's
 * own policy is in `apps/web/security-headers.conf`.
 *
 * Swagger UI (`/api/docs`, outside production) is a page, so it gets the
 * least it needs: scripts, styles and fonts from the API itself (its page
 * has fixed inline `<style>` blocks, so styles allow inline too), images
 * from itself and data: URLs, and requests back to the API for "Try it out".
 */
export function useSecurityHeaders(app: INestApplication): void {
  const shared = {
    xFrameOptions: { action: 'deny' as const },
  };
  const api = helmet({
    ...shared,
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  });
  const docs = helmet({
    ...shared,
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  });
  app.use((req: Request, res: Response, next: NextFunction) =>
    (isApiDocsPath(req.path) ? docs : api)(req, res, next),
  );
}
