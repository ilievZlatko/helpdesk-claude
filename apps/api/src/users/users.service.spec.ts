import { TicketStatus, UserRole, UserStatus } from '@helpdesk/shared';
import type { AuthService } from '@thallesp/nestjs-better-auth';
import { APIError } from 'better-auth/api';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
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

  it('selects only the listed fields of users that are not deleted, sorted by name then email', async () => {
    findMany.mockResolvedValue([]);
    await service.list(now);

    expect(findMany).toHaveBeenCalledWith({
      where: { deletedAt: null },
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

describe('UsersService.update', () => {
  const userUpdate = vi.fn();
  const accountUpdateMany = vi.fn();
  const accountCreate = vi.fn();
  const tx = {
    user: { update: userUpdate },
    account: { updateMany: accountUpdateMany, create: accountCreate },
  };
  const $transaction = vi.fn((run: (client: typeof tx) => unknown) => run(tx));
  const hash = vi.fn(async (password: string) => `hashed:${password}`);
  const service = new UsersService(
    { $transaction } as unknown as PrismaService,
    {
      instance: { $context: Promise.resolve({ password: { hash } }) },
    } as unknown as AuthService<Auth>,
  );
  const createdAt = new Date('2026-11-01T09:00:00.000Z');
  const row = {
    id: 'u_ada',
    name: 'Ada King',
    email: 'ada.king@example.com',
    role: UserRole.Agent,
    image: null,
    banned: false,
    banExpires: null,
    createdAt,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    userUpdate.mockResolvedValue(row);
    accountUpdateMany.mockResolvedValue({ count: 1 });
  });

  it('updates the name and email and returns the user as a list item', async () => {
    await expect(
      service.update(
        'u_ada',
        { name: 'Ada King', email: 'ada.king@example.com' },
        now,
      ),
    ).resolves.toEqual({
      id: 'u_ada',
      name: 'Ada King',
      email: 'ada.king@example.com',
      role: UserRole.Agent,
      image: null,
      status: UserStatus.Active,
      createdAt: createdAt.toISOString(),
    });
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u_ada', deletedAt: null },
        data: { name: 'Ada King', email: 'ada.king@example.com' },
      }),
    );
  });

  it('leaves the password alone when none is given', async () => {
    await service.update('u_ada', { name: 'Ada King', email: row.email });
    expect(hash).not.toHaveBeenCalled();
    expect(accountUpdateMany).not.toHaveBeenCalled();
    expect(accountCreate).not.toHaveBeenCalled();
  });

  it('stores the hash of a new password on the credential account', async () => {
    await service.update('u_ada', {
      name: 'Ada King',
      email: row.email,
      password: 'new-password',
    });
    expect(hash).toHaveBeenCalledWith('new-password');
    expect(accountUpdateMany).toHaveBeenCalledWith({
      where: { userId: 'u_ada', providerId: 'credential' },
      data: { password: 'hashed:new-password' },
    });
    expect(accountCreate).not.toHaveBeenCalled();
  });

  it('creates a credential account when the user has none', async () => {
    accountUpdateMany.mockResolvedValue({ count: 0 });
    await service.update('u_ada', {
      name: 'Ada King',
      email: row.email,
      password: 'new-password',
    });
    expect(accountCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u_ada',
        accountId: 'u_ada',
        providerId: 'credential',
        password: 'hashed:new-password',
      }),
    });
  });

  it('throws NotFoundException for an unknown id', async () => {
    userUpdate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.update('u_missing', { name: 'Ada King', email: row.email }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws ConflictException when the email belongs to another user', async () => {
    userUpdate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.update('u_ada', { name: 'Ada King', email: 'taken@example.com' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rethrows other errors', async () => {
    const error = new Error('database down');
    userUpdate.mockRejectedValue(error);
    await expect(
      service.update('u_ada', { name: 'Ada King', email: row.email }),
    ).rejects.toBe(error);
  });
});

describe('UsersService.delete', () => {
  const userUpdateMany = vi.fn();
  const userFindUnique = vi.fn();
  const sessionDeleteMany = vi.fn();
  const ticketUpdateMany = vi.fn();
  const tx = {
    user: { updateMany: userUpdateMany, findUnique: userFindUnique },
    session: { deleteMany: sessionDeleteMany },
    ticket: { updateMany: ticketUpdateMany },
  };
  const $transaction = vi.fn((run: (client: typeof tx) => unknown) => run(tx));
  const service = new UsersService(
    { $transaction } as unknown as PrismaService,
    {} as AuthService<Auth>,
  );

  beforeEach(() => vi.clearAllMocks());

  it('marks an agent as deleted, ends their sessions and unassigns their unfinished tickets', async () => {
    userUpdateMany.mockResolvedValue({ count: 1 });

    await expect(service.delete('u_liam', now)).resolves.toBeUndefined();

    expect(userUpdateMany).toHaveBeenCalledWith({
      where: { id: 'u_liam', deletedAt: null, role: { not: UserRole.Admin } },
      data: { deletedAt: now },
    });
    expect(sessionDeleteMany).toHaveBeenCalledWith({
      where: { userId: 'u_liam' },
    });
    expect(ticketUpdateMany).toHaveBeenCalledWith({
      where: { assigneeId: 'u_liam', status: { not: TicketStatus.Closed } },
      data: { assigneeId: null },
    });
  });

  it('refuses to delete an admin', async () => {
    userUpdateMany.mockResolvedValue({ count: 0 });
    userFindUnique.mockResolvedValue({ role: UserRole.Admin, deletedAt: null });

    await expect(service.delete('u_admin')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(sessionDeleteMany).not.toHaveBeenCalled();
    expect(ticketUpdateMany).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown id', null],
    ['an already deleted user', { role: UserRole.Agent, deletedAt: now }],
  ])('throws NotFoundException for %s', async (_, user) => {
    userUpdateMany.mockResolvedValue({ count: 0 });
    userFindUnique.mockResolvedValue(user);

    await expect(service.delete('u_x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(sessionDeleteMany).not.toHaveBeenCalled();
    expect(ticketUpdateMany).not.toHaveBeenCalled();
  });
});
