import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';

/** Where Swagger UI is served, under the global `/api` prefix. */
export const API_DOCS_PATH = 'docs';

/** The session cookie better-auth sets on sign-in. */
export const SESSION_COOKIE = 'better-auth.session_token';

/** Security scheme names, used by the controllers' decorators. */
export const SESSION_AUTH = 'session';
export const WEBHOOK_AUTH = 'webhook';

const DESCRIPTION = `The helpdesk's REST API, used by the web app.

**Signing in.** Every route needs a session except \`/api/health\` and the email webhook. Sign in with \`POST /api/auth/sign-in/email\` (body: \`{ "email", "password" }\`; better-auth's routes live under \`/api/auth/*\` and aren't listed here). The response sets the \`${SESSION_COOKIE}\` cookie, which the browser then sends with every request, so "Try it out" works once you are signed in to the web app in the same browser.

**Errors** are JSON: \`{ "statusCode", "message", "error" }\`.

Request and response schemas come from the shared Zod schemas (\`@helpdesk/shared\`) that also validate them.`;

/** The OpenAPI document for every route of `app`. */
export function createApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Helpdesk API')
    .setDescription(DESCRIPTION)
    .setVersion('1.0')
    // In this order in Swagger UI; the names are the controllers' (the
    // default tags, from the class names).
    .addTag(
      'Tickets',
      'The ticket queue, a ticket and its thread, replies and AI help',
    )
    .addTag('Dashboard', 'Statistics for the home page')
    .addTag('Users', 'The signed-in user, and user management (admins)')
    .addTag('Email', 'Webhooks the email provider (Postmark) calls')
    .addTag('Health', 'Liveness and database check')
    .addCookieAuth(SESSION_COOKIE, undefined, SESSION_AUTH)
    .addBasicAuth(
      {
        type: 'http',
        scheme: 'basic',
        description:
          'INBOUND_EMAIL_WEBHOOK_USER / INBOUND_EMAIL_WEBHOOK_PASSWORD, sent by Postmark',
      },
      WEBHOOK_AUTH,
    )
    .build();
  return SwaggerModule.createDocument(app, config);
}

/**
 * Serves Swagger UI at `/api/docs` and the document at `/api/docs-json`.
 * Only call it outside production: these routes skip the guards, so they
 * would describe the API to anyone.
 */
export function useApiDocs(app: INestApplication): void {
  SwaggerModule.setup(API_DOCS_PATH, app, () => createApiDocument(app), {
    useGlobalPrefix: true,
    raw: ['json'],
    customSiteTitle: 'Helpdesk API',
    swaggerOptions: {
      // Send the session cookie with "Try it out" requests.
      withCredentials: true,
      persistAuthorization: true,
    },
  });
}
