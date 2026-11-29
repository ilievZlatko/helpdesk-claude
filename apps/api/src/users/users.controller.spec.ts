import { Test } from '@nestjs/testing';
import {
  UserRole,
  UserStatus,
  currentUserSchema,
  type UserListItem,
} from '@helpdesk/shared';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Auth } from '../auth/auth.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

describe('UsersController', () => {
  let controller: UsersController;
  const users = {
    list: vi.fn<() => Promise<UserListItem[]>>(),
    create: vi.fn<() => Promise<UserListItem>>(),
    update: vi.fn<() => Promise<UserListItem>>(),
    delete: vi.fn<() => Promise<void>>(),
  };

  const session = (user: Record<string, unknown>) =>
    ({
      user: {
        id: 'u_123',
        name: 'Maya Thompson',
        email: 'maya.thompson@example.com',
        emailVerified: true,
        image: undefined,
        role: UserRole.Agent,
        banned: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...user,
      },
      session: {},
    }) as unknown as UserSession<Auth>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: users }],
    }).compile();
    controller = moduleRef.get(UsersController);
  });

  it('returns only the public fields of the current user', () => {
    const me = controller.me(session({}));

    expect(me).toEqual({
      id: 'u_123',
      name: 'Maya Thompson',
      email: 'maya.thompson@example.com',
      role: UserRole.Agent,
      image: null,
    });
    expect(currentUserSchema.safeParse(me).success).toBe(true);
  });

  it('returns the admin role for admins', () => {
    expect(controller.me(session({ role: UserRole.Admin })).role).toBe(
      UserRole.Admin,
    );
  });

  it('fails loudly on a role outside admin | agent', () => {
    expect(() => controller.me(session({ role: 'user' }))).toThrow();
  });

  describe('list', () => {
    const maya: UserListItem = {
      id: 'u_123',
      name: 'Maya Thompson',
      email: 'maya.thompson@example.com',
      role: UserRole.Agent,
      status: UserStatus.Active,
      image: null,
      createdAt: '2026-11-28T10:00:00.000Z',
    };

    it('returns the users from the service', async () => {
      users.list.mockResolvedValue([maya]);
      await expect(controller.list()).resolves.toEqual({ users: [maya] });
    });

    it('fails loudly on a user that does not match the schema', async () => {
      users.list.mockResolvedValue([
        { ...maya, role: 'user' } as unknown as UserListItem,
      ]);
      await expect(controller.list()).rejects.toThrow();
    });
  });

  describe('create', () => {
    const ada: UserListItem = {
      id: 'u_ada',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: UserRole.Agent,
      status: UserStatus.Active,
      image: null,
      createdAt: '2026-11-28T10:00:00.000Z',
    };
    const body = {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'correct-horse',
    };

    it('creates the user through the service', async () => {
      users.create.mockResolvedValue(ada);
      await expect(controller.create(body)).resolves.toEqual({ user: ada });
      expect(users.create).toHaveBeenCalledWith(body);
    });
  });

  describe('update', () => {
    const ada: UserListItem = {
      id: 'u_ada',
      name: 'Ada King',
      email: 'ada.king@example.com',
      role: UserRole.Agent,
      status: UserStatus.Active,
      image: null,
      createdAt: '2026-11-28T10:00:00.000Z',
    };

    it('updates the user through the service', async () => {
      const body = { name: 'Ada King', email: 'ada.king@example.com' };
      users.update.mockResolvedValue(ada);
      await expect(controller.update('u_ada', body)).resolves.toEqual({
        user: ada,
      });
      expect(users.update).toHaveBeenCalledWith('u_ada', body);
    });
  });

  describe('delete', () => {
    it('deletes the user through the service', async () => {
      users.delete.mockResolvedValue();
      await expect(controller.delete('u_liam')).resolves.toBeUndefined();
      expect(users.delete).toHaveBeenCalledWith('u_liam');
    });
  });
});
