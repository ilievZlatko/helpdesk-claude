import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  UserRole,
  UserStatus,
  createUserResponseSchema,
  currentUserSchema,
  userListResponseSchema,
} from '@helpdesk/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { CreatedSessions } from './sessions.js';

// Created by test/global-setup.ts before any e2e file runs.
const agent = inject('seedUser');
const admin = inject('adminUser');

describe('Users (e2e)', () => {
  let app: INestApplication<App>;
  const sessions = new CreatedSessions();
  /** Emails of users the POST tests create, deleted afterwards. */
  const createdEmails: string[] = [];

  function newUser() {
    const email = `e2e-create-${randomUUID()}@example.com`;
    createdEmails.push(email);
    return { name: 'Ada Lovelace', email, password: 'correct-horse' };
  }

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ bodyParser: false });
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    // Remove only the sessions these tests created.
    const prisma = app.get(PrismaService);
    await sessions.deleteAll(prisma);
    // Cascades to their accounts and sessions.
    await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
    await app.close();
  });

  async function signIn(email: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .send({ email, password })
      .expect(200);
    const cookie = (res.get('Set-Cookie') ?? []).find((c) =>
      c.includes('session_token='),
    );
    expect(cookie).toBeDefined();
    return sessions.track(cookie!.split(';')[0]!);
  }

  describe('GET /api/users/me', () => {
    it('returns 401 without a session', async () => {
      await request(app.getHttpServer()).get('/api/users/me').expect(401);
    });

    it('returns the signed-in agent', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users/me')
        .set('Cookie', await signIn(agent.email, agent.password))
        .expect(200);

      const me = currentUserSchema.parse(res.body);
      expect(me).toMatchObject({
        name: agent.name,
        email: agent.email,
        role: UserRole.Agent,
      });
      // Only the public fields are returned.
      expect(Object.keys(res.body).sort()).toEqual(
        ['email', 'id', 'image', 'name', 'role'].sort(),
      );
    });

    it('returns the admin role for the admin', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users/me')
        .set('Cookie', await signIn(admin.email, admin.password))
        .expect(200);

      expect(currentUserSchema.parse(res.body)).toMatchObject({
        email: admin.email,
        role: UserRole.Admin,
      });
    });
  });

  describe('GET /api/users', () => {
    it('returns 401 without a session', async () => {
      await request(app.getHttpServer()).get('/api/users').expect(401);
    });

    it('returns 403 for an agent', async () => {
      await request(app.getHttpServer())
        .get('/api/users')
        .set('Cookie', await signIn(agent.email, agent.password))
        .expect(403);
    });

    it('lists the users for the admin, sorted by name', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users')
        .set('Cookie', await signIn(admin.email, admin.password))
        .expect(200);

      const { users } = userListResponseSchema.parse(res.body);
      expect(users).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            email: admin.email,
            role: UserRole.Admin,
            status: UserStatus.Active,
          }),
          expect.objectContaining({
            name: agent.name,
            email: agent.email,
            role: UserRole.Agent,
            status: UserStatus.Active,
          }),
        ]),
      );
      const names = users.map((user) => user.name);
      expect(names).toEqual(
        [...names].sort((a, b) => a.localeCompare(b, 'en')),
      );
      // Only the listed fields: no ban details or other internals.
      expect(Object.keys(res.body.users[0]).sort()).toEqual(
        ['createdAt', 'email', 'id', 'image', 'name', 'role', 'status'].sort(),
      );
    });
  });

  describe('POST /api/users', () => {
    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .post('/api/users')
        .send(newUser())
        .expect(401);
    });

    it('returns 403 for an agent', async () => {
      const user = newUser();
      await request(app.getHttpServer())
        .post('/api/users')
        .set('Cookie', await signIn(agent.email, agent.password))
        .send(user)
        .expect(403);
      const count = await app
        .get(PrismaService)
        .user.count({ where: { email: user.email } });
      expect(count).toBe(0);
    });

    it.each([
      ['a short name', { name: 'Al' }],
      ['an invalid email', { email: 'not-an-email' }],
      ['a short password', { password: '1234567' }],
    ])('returns 400 for %s', async (_, override) => {
      await request(app.getHttpServer())
        .post('/api/users')
        .set('Cookie', await signIn(admin.email, admin.password))
        .send({ ...newUser(), ...override })
        .expect(400);
    });

    it('creates an agent who can then sign in', async () => {
      const user = newUser();
      const res = await request(app.getHttpServer())
        .post('/api/users')
        .set('Cookie', await signIn(admin.email, admin.password))
        .send({ ...user, email: user.email.toUpperCase() })
        .expect(201);

      expect(createUserResponseSchema.parse(res.body).user).toMatchObject({
        name: user.name,
        email: user.email,
        role: UserRole.Agent,
        status: UserStatus.Active,
      });
      await signIn(user.email, user.password);
    });

    it('returns 409 when the email is taken', async () => {
      await request(app.getHttpServer())
        .post('/api/users')
        .set('Cookie', await signIn(admin.email, admin.password))
        .send({ ...newUser(), email: agent.email })
        .expect(409);
    });
  });
});
