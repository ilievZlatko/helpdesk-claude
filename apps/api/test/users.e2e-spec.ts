import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  TicketStatus,
  UserRole,
  UserStatus,
  createUserResponseSchema,
  currentUserSchema,
  updateUserResponseSchema,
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

  describe('PATCH /api/users/:id', () => {
    /** Creates a user through the API and returns its id. */
    async function createdUser(adminCookie: string) {
      const user = newUser();
      const res = await request(app.getHttpServer())
        .post('/api/users')
        .set('Cookie', adminCookie)
        .send(user)
        .expect(201);
      return { ...user, id: createUserResponseSchema.parse(res.body).user.id };
    }

    async function passwordHash(userId: string) {
      const account = await app.get(PrismaService).account.findFirst({
        where: { userId, providerId: 'credential' },
        select: { password: true },
      });
      return account?.password;
    }

    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .patch('/api/users/whatever')
        .send({ name: 'Ada King', email: 'ada@example.com' })
        .expect(401);
    });

    it('returns 403 for an agent', async () => {
      const user = await createdUser(await signIn(admin.email, admin.password));
      await request(app.getHttpServer())
        .patch(`/api/users/${user.id}`)
        .set('Cookie', await signIn(agent.email, agent.password))
        .send({ name: 'Hacked Name', email: user.email })
        .expect(403);
      const stored = await app
        .get(PrismaService)
        .user.findUniqueOrThrow({ where: { id: user.id } });
      expect(stored.name).toBe(user.name);
    });

    it.each([
      ['a short name', { name: 'Al' }],
      ['an invalid email', { email: 'not-an-email' }],
      ['a short password', { password: '1234567' }],
    ])('returns 400 for %s', async (_, override) => {
      const adminCookie = await signIn(admin.email, admin.password);
      const user = await createdUser(adminCookie);
      await request(app.getHttpServer())
        .patch(`/api/users/${user.id}`)
        .set('Cookie', adminCookie)
        .send({ name: user.name, email: user.email, ...override })
        .expect(400);
    });

    it('returns 404 for an unknown user', async () => {
      await request(app.getHttpServer())
        .patch(`/api/users/${randomUUID()}`)
        .set('Cookie', await signIn(admin.email, admin.password))
        .send({ name: 'Ada King', email: `${randomUUID()}@example.com` })
        .expect(404);
    });

    it('updates the name and email and keeps the password when none is sent', async () => {
      const adminCookie = await signIn(admin.email, admin.password);
      const user = await createdUser(adminCookie);
      const hashBefore = await passwordHash(user.id);
      const email = `e2e-edit-${randomUUID()}@example.com`;
      createdEmails.push(email);

      const res = await request(app.getHttpServer())
        .patch(`/api/users/${user.id}`)
        .set('Cookie', adminCookie)
        .send({ name: '  Ada King ', email: email.toUpperCase(), password: '' })
        .expect(200);

      expect(updateUserResponseSchema.parse(res.body).user).toMatchObject({
        id: user.id,
        name: 'Ada King',
        email,
        role: UserRole.Agent,
      });
      expect(await passwordHash(user.id)).toBe(hashBefore);
      // The old password still works, with the new email.
      await signIn(email, user.password);
    });

    it('changes the password when one is sent', async () => {
      const adminCookie = await signIn(admin.email, admin.password);
      const user = await createdUser(adminCookie);

      await request(app.getHttpServer())
        .patch(`/api/users/${user.id}`)
        .set('Cookie', adminCookie)
        .send({
          name: user.name,
          email: user.email,
          password: 'a-brand-new-password',
        })
        .expect(200);

      await signIn(user.email, 'a-brand-new-password');
      await request(app.getHttpServer())
        .post('/api/auth/sign-in/email')
        .send({ email: user.email, password: user.password })
        .expect(401);
    });

    it('returns 409 and changes nothing when the email is taken', async () => {
      const adminCookie = await signIn(admin.email, admin.password);
      const user = await createdUser(adminCookie);
      const hashBefore = await passwordHash(user.id);

      await request(app.getHttpServer())
        .patch(`/api/users/${user.id}`)
        .set('Cookie', adminCookie)
        .send({
          name: 'Ada King',
          email: agent.email,
          password: 'a-brand-new-password',
        })
        .expect(409);

      const stored = await app
        .get(PrismaService)
        .user.findUniqueOrThrow({ where: { id: user.id } });
      expect(stored).toMatchObject({ name: user.name, email: user.email });
      expect(await passwordHash(user.id)).toBe(hashBefore);
    });
  });

  describe('DELETE /api/users/:id', () => {
    async function createdUser(adminCookie: string) {
      const user = newUser();
      const res = await request(app.getHttpServer())
        .post('/api/users')
        .set('Cookie', adminCookie)
        .send(user)
        .expect(201);
      return { ...user, id: createUserResponseSchema.parse(res.body).user.id };
    }

    async function adminId() {
      const { id } = await app
        .get(PrismaService)
        .user.findUniqueOrThrow({ where: { email: admin.email } });
      return id;
    }

    it('returns 401 without a session', async () => {
      await request(app.getHttpServer())
        .delete('/api/users/whatever')
        .expect(401);
    });

    it('returns 403 for an agent and deletes nothing', async () => {
      const user = await createdUser(await signIn(admin.email, admin.password));
      await request(app.getHttpServer())
        .delete(`/api/users/${user.id}`)
        .set('Cookie', await signIn(agent.email, agent.password))
        .expect(403);
      const stored = await app
        .get(PrismaService)
        .user.findUniqueOrThrow({ where: { id: user.id } });
      expect(stored.deletedAt).toBeNull();
    });

    it('returns 403 when the target is an admin', async () => {
      await request(app.getHttpServer())
        .delete(`/api/users/${await adminId()}`)
        .set('Cookie', await signIn(admin.email, admin.password))
        .expect(403);
      const stored = await app
        .get(PrismaService)
        .user.findUniqueOrThrow({ where: { email: admin.email } });
      expect(stored.deletedAt).toBeNull();
    });

    it("puts the agent's unfinished tickets back in the queue", async () => {
      const adminCookie = await signIn(admin.email, admin.password);
      const user = await createdUser(adminCookie);
      const prisma = app.get(PrismaService);
      const requesterEmail = `e2e-requester-${randomUUID()}@example.com`;
      const ticket = (status: TicketStatus) =>
        prisma.ticket.create({
          data: {
            subject: `${status} ticket`,
            status,
            requesterEmail,
            assigneeId: user.id,
          },
          select: { id: true },
        });
      try {
        const open = await ticket(TicketStatus.Open);
        const resolved = await ticket(TicketStatus.Resolved);
        const closed = await ticket(TicketStatus.Closed);

        await request(app.getHttpServer())
          .delete(`/api/users/${user.id}`)
          .set('Cookie', adminCookie)
          .expect(204);

        const assignee = async ({ id }: { id: string }) =>
          (await prisma.ticket.findUniqueOrThrow({ where: { id } })).assigneeId;
        expect(await assignee(open)).toBeNull();
        expect(await assignee(resolved)).toBeNull();
        expect(await assignee(closed)).toBe(user.id);
      } finally {
        await prisma.ticket.deleteMany({ where: { requesterEmail } });
      }
    });

    it('returns 404 for an unknown user', async () => {
      await request(app.getHttpServer())
        .delete(`/api/users/${randomUUID()}`)
        .set('Cookie', await signIn(admin.email, admin.password))
        .expect(404);
    });

    it('soft-deletes an agent: hidden from the list, signed out, and unable to sign in', async () => {
      const adminCookie = await signIn(admin.email, admin.password);
      const user = await createdUser(adminCookie);
      const userCookie = await signIn(user.email, user.password);

      await request(app.getHttpServer())
        .delete(`/api/users/${user.id}`)
        .set('Cookie', adminCookie)
        .expect(204);

      // The row stays, marked as deleted.
      const stored = await app
        .get(PrismaService)
        .user.findUniqueOrThrow({ where: { id: user.id } });
      expect(stored.deletedAt).toBeInstanceOf(Date);

      const list = await request(app.getHttpServer())
        .get('/api/users')
        .set('Cookie', adminCookie)
        .expect(200);
      expect(
        userListResponseSchema
          .parse(list.body)
          .users.map((listed) => listed.id),
      ).not.toContain(user.id);

      // Their existing session is gone.
      await request(app.getHttpServer())
        .get('/api/users/me')
        .set('Cookie', userCookie)
        .expect(401);

      // Signing in fails exactly like a wrong password.
      const deletedSignIn = await request(app.getHttpServer())
        .post('/api/auth/sign-in/email')
        .send({ email: user.email, password: user.password })
        .expect(401);
      const wrongPassword = await request(app.getHttpServer())
        .post('/api/auth/sign-in/email')
        .send({ email: agent.email, password: 'not-the-password' })
        .expect(401);
      expect(deletedSignIn.body).toEqual(wrongPassword.body);
    });

    it('treats a deleted user as gone: 404 on edit and on a second delete, 409 on reusing the email', async () => {
      const adminCookie = await signIn(admin.email, admin.password);
      const user = await createdUser(adminCookie);
      await request(app.getHttpServer())
        .delete(`/api/users/${user.id}`)
        .set('Cookie', adminCookie)
        .expect(204);

      await request(app.getHttpServer())
        .patch(`/api/users/${user.id}`)
        .set('Cookie', adminCookie)
        .send({ name: 'Back Again', email: user.email })
        .expect(404);
      await request(app.getHttpServer())
        .delete(`/api/users/${user.id}`)
        .set('Cookie', adminCookie)
        .expect(404);
      await request(app.getHttpServer())
        .post('/api/users')
        .set('Cookie', adminCookie)
        .send({ ...newUser(), email: user.email })
        .expect(409);
    });
  });
});
