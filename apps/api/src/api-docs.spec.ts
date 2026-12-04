import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  SESSION_AUTH,
  SESSION_COOKIE,
  WEBHOOK_AUTH,
  createApiDocument,
  useApiDocs,
} from './api-docs.js';
import { DashboardController } from './dashboard/dashboard.controller.js';
import { EmailController } from './email/email.controller.js';
import { HealthController } from './health/health.controller.js';
import { useSecurityHeaders } from './security-headers.js';
import { TicketsController } from './tickets/tickets.controller.js';
import { UsersController } from './users/users.controller.js';

/** The real controllers, with their services stubbed (never called). */
async function createApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    controllers: [
      TicketsController,
      UsersController,
      DashboardController,
      EmailController,
      HealthController,
    ],
  })
    .useMocker(() => ({}))
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.setGlobalPrefix('api');
  return app;
}

describe('createApiDocument', () => {
  let app: INestApplication<App>;
  let doc: OpenAPIObject;

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    doc = createApiDocument(app);
  });

  afterAll(() => app.close());

  it('lists every route under /api, each with a summary', () => {
    const operations = Object.entries(doc.paths).flatMap(([path, item]) =>
      Object.entries(item).map(([method, op]) => ({ path, method, op })),
    );

    expect(operations.map(({ method, path }) => `${method} ${path}`)).toEqual(
      expect.arrayContaining([
        'get /api/tickets',
        'get /api/tickets/{id}',
        'patch /api/tickets/{id}',
        'post /api/tickets/{id}/replies',
        'post /api/tickets/{id}/summary',
        'post /api/users',
        'delete /api/users/{id}',
        'get /api/dashboard/stats',
        'post /api/webhooks/email/inbound',
        'get /api/health',
      ]),
    );
    for (const { op } of operations) {
      expect(op.summary).toEqual(expect.any(String));
    }
  });

  it('takes request schemas from the shared Zod schemas', () => {
    const update = doc.paths['/api/tickets/{id}']!.patch!;
    expect(update.requestBody).toMatchObject({
      content: {
        'application/json': {
          schema: {
            properties: {
              status: { enum: ['open', 'resolved', 'closed'] },
            },
          },
        },
      },
    });

    const params = doc.paths['/api/tickets']!.get!.parameters;
    expect(params).toContainEqual(
      expect.objectContaining({
        name: 'pageSize',
        in: 'query',
        schema: expect.objectContaining({ default: 10, maximum: 100 }),
      }),
    );
  });

  it('describes success responses with the shared schemas', () => {
    expect(doc.paths['/api/tickets/{id}']!.get!.responses['200']).toMatchObject(
      {
        content: {
          'application/json': {
            schema: {
              properties: { messages: { type: 'array' } },
            },
          },
        },
      },
    );
    expect(doc.paths['/api/users/{id}']!.delete!.responses).toHaveProperty(
      '204',
    );
  });

  it('says how each route is authenticated', () => {
    expect(doc.components?.securitySchemes).toMatchObject({
      [SESSION_AUTH]: { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE },
      [WEBHOOK_AUTH]: { type: 'http', scheme: 'basic' },
    });
    expect(doc.paths['/api/tickets']!.get!.security).toEqual([
      { [SESSION_AUTH]: [] },
    ]);
    expect(doc.paths['/api/webhooks/email/inbound']!.post!.security).toEqual([
      { [WEBHOOK_AUTH]: [] },
    ]);
    expect(doc.paths['/api/health']!.get!.security).toBeUndefined();
  });
});

describe('useApiDocs', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp();
    useSecurityHeaders(app);
    useApiDocs(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('serves Swagger UI with a policy that lets only its own files run', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs').expect(200);

    expect(res.headers['content-type']).toMatch(/text\/html/);
    const csp = res.headers['content-security-policy'];
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(csp).toContain("frame-ancestors 'none'");

    await request(app.getHttpServer())
      .get('/api/docs/swagger-ui-init.js')
      .expect(200)
      .expect('content-security-policy', csp);
  });

  it('serves the document as JSON, under the strict API policy', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);

    expect(res.body).toMatchObject({
      openapi: expect.any(String),
      info: { title: 'Helpdesk API' },
    });
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'none';frame-ancestors 'none'",
    );
  });
});
