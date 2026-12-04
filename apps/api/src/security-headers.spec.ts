import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { isApiDocsPath, useSecurityHeaders } from './security-headers.js';

@Controller()
class PingController {
  @Get('ping')
  ping() {
    return { ok: true };
  }
}

describe('useSecurityHeaders', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PingController],
    }).compile();
    app = moduleRef.createNestApplication();
    useSecurityHeaders(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('allows no content to run and forbids framing', async () => {
    const { headers } = await request(app.getHttpServer())
      .get('/ping')
      .expect(200);
    expect(headers['content-security-policy']).toBe(
      "default-src 'none';frame-ancestors 'none'",
    );
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['x-powered-by']).toBeUndefined();
  });
});

describe('isApiDocsPath', () => {
  it.each([
    ['/api/docs', true],
    ['/api/docs/', true],
    ['/api/docs/swagger-ui-bundle.js', true],
    ['/api/docs-json', false],
    ['/api/documents', false],
    ['/api/tickets', false],
  ])('%s → %s', (path, expected) => {
    expect(isApiDocsPath(path)).toBe(expected);
  });
});
