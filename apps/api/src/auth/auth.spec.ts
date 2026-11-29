import type { PrismaClient } from '../generated/prisma/client.js';
import { createAuth, type AuthEnv } from './auth.js';

// createAuth only stores the client; nothing here talks to the database.
const prisma = {} as PrismaClient;

const env: AuthEnv = {
  NODE_ENV: 'development',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
  WEB_ORIGIN: 'http://localhost:5173',
  CLIENT_IP_HEADER: undefined,
  TRUSTED_PROXIES: undefined,
};

describe('createAuth rate limiting', () => {
  it('is on in production, stored in the database', () => {
    const { rateLimit } = createAuth(prisma, {
      ...env,
      NODE_ENV: 'production',
    }).options;
    expect(rateLimit).toMatchObject({ enabled: true, storage: 'database' });
  });

  it.each(['development', 'test'] as const)('is off in %s', (NODE_ENV) => {
    const { rateLimit } = createAuth(prisma, { ...env, NODE_ENV }).options;
    expect(rateLimit?.enabled).toBe(false);
  });

  it.each(['development', 'test', 'production'] as const)(
    'keeps the Origin/CSRF checks on in %s',
    (NODE_ENV) => {
      const { advanced } = createAuth(prisma, { ...env, NODE_ENV }).options;
      expect(advanced?.disableOriginCheck).toBe(false);
      expect(advanced).not.toHaveProperty('disableCSRFCheck');
    },
  );

  it('reads the client IP from CLIENT_IP_HEADER when set', () => {
    const { advanced } = createAuth(prisma, {
      ...env,
      CLIENT_IP_HEADER: 'fly-client-ip',
    }).options;
    expect(advanced?.ipAddress?.ipAddressHeaders).toEqual(['fly-client-ip']);
  });

  it('passes TRUSTED_PROXIES through for X-Forwarded-For', () => {
    const { advanced } = createAuth(prisma, {
      ...env,
      TRUSTED_PROXIES: ['10.0.0.0/8'],
    }).options;
    expect(advanced?.ipAddress?.trustedProxies).toEqual(['10.0.0.0/8']);
    expect(advanced?.ipAddress?.ipAddressHeaders).toBeUndefined();
  });
});

describe('createAuth session hook', () => {
  const findUnique = vi.fn();
  const create = createAuth(
    { user: { findUnique } } as unknown as PrismaClient,
    env,
  ).options.databaseHooks!.session!.create!;
  type Session = Parameters<NonNullable<typeof create.before>>[0];
  const runBefore = () => create.before!({ userId: 'u_1' } as Session);

  beforeEach(() => findUnique.mockReset());

  it('lets a user who is not deleted get a session', async () => {
    findUnique.mockResolvedValue({ deletedAt: null });
    await expect(runBefore()).resolves.toBeUndefined();
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'u_1' },
      select: { deletedAt: true },
    });
  });

  it('refuses a soft-deleted user with the wrong-password error', async () => {
    findUnique.mockResolvedValue({ deletedAt: new Date() });
    await expect(runBefore()).rejects.toMatchObject({
      statusCode: 401,
      body: expect.objectContaining({ code: 'INVALID_EMAIL_OR_PASSWORD' }),
    });
  });
});
