import { UserRole, UserStatus } from '@helpdesk/shared';
import type { AuthService } from '@thallesp/nestjs-better-auth';
import { APIError } from 'better-auth/api';
import { ConflictException } from '@nestjs/common';
import type { Auth } from '../auth/auth.js';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { UsersService, userStatus } from './users.service.js';

const now = new Date('2026-11-28T12:00:00.000Z');
const hourAgo = new Date('2026-11-28T11:00:00.000Z');
const inAnHour = new Date('2026-11-28T13:00:00.000Z');

describe('userStatus', () => {
  it.each([
    ['not banned', { banned: false, banExpires: null }, UserStatus.Active],
    ['banned is null', { banned: null, banExpires: null }, UserStatus.Active],
    [
      'banned without expiry',
      { banned: true, banExpires: null },
      UserStatus.Deactivated,
    ],
    [
      'banned until later',
      { banned: true, banExpires: inAnHour },
      UserStatus.Deactivated,
    ],
    [
      'banned until a time that has passed',
      { banned: true, banExpires: hourAgo },
      UserStatus.Active,
    ],
  ])('%s', (_, ban, expected) => {
    expect(userStatus(ban, now)).toBe(expected);
  });
});

describe('UsersService.list', () => {
  const findMany = vi.fn();
  const service = new UsersService(
    { user: { findMany } } as unknown as PrismaService,
    {} as AuthService<Auth>,
  );

  beforeEach(() => findMany.mockReset());

  it('selects only the listed fields, sorted by name then email', async () => {
    findMany.mockResolvedValue([]);
    await service.list(now);

    expect(findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        image: true,
        banned: true,
        banExpires: true,
        createdAt: true,
      },
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
    });
  });

  it('maps the ban to a status and createdAt to an ISO string', async () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    findMany.mockResolvedValue([
      {
        id: 'u_1',
        name: 'Liam Chen',
        email: 'liam.chen@example.com',
        role: UserRole.Agent,
        image: null,
        banned: true,
        banExpires: null,
        createdAt,
      },
    ]);

    await expect(service.list(now)).resolves.toEqual([
      {
        id: 'u_1',
        name: 'Liam Chen',
        email: 'liam.chen@example.com',
        role: UserRole.Agent,
        image: null,
        status: UserStatus.Deactivated,
        createdAt: '2026-01-02T03:04:05.000Z',
      },
    ]);
  });
});

describe('UsersService.create', () => {
  const createUser = vi.fn();
  const findUniqueOrThrow = vi.fn();
  const service = new UsersService(
    { user: { findUniqueOrThrow } } as unknown as PrismaService,
    { api: { createUser } } as unknown as AuthService<Auth>,
  );
  const input = {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    password: 'correct-horse',
  };

  beforeEach(() => {
    createUser.mockReset();
    findUniqueOrThrow.mockReset();
  });

  it('creates an agent through better-auth and returns it as a list item', async () => {
    const createdAt = new Date('2026-11-28T12:00:00.000Z');
    createUser.mockResolvedValue({ user: { id: 'u_ada' } });
    findUniqueOrThrow.mockResolvedValue({
      id: 'u_ada',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: UserRole.Agent,
      image: null,
      banned: false,
      banExpires: null,
      createdAt,
    });

    await expect(service.create(input, now)).resolves.toEqual({
      id: 'u_ada',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: UserRole.Agent,
      image: null,
      status: UserStatus.Active,
      createdAt: createdAt.toISOString(),
    });
    // No headers: a server-side call, already authorized by the controller.
    expect(createUser).toHaveBeenCalledWith({
      body: { ...input, role: UserRole.Agent },
    });
    expect(findUniqueOrThrow).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u_ada' } }),
    );
  });

  it('throws ConflictException when better-auth reports the email is taken', async () => {
    createUser.mockRejectedValue(
      APIError.from('BAD_REQUEST', {
        code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
        message: 'User already exists. Use another email.',
      }),
    );
    await expect(service.create(input)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('throws ConflictException on a unique-constraint race', async () => {
    createUser.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.create(input)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rethrows other errors', async () => {
    const error = new Error('database down');
    createUser.mockRejectedValue(error);
    await expect(service.create(input)).rejects.toBe(error);
  });
});
