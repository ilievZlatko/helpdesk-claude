import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  TicketStatus,
  UserRole,
  UserStatus,
  type CreateUserInput,
  type UpdateUserInput,
  type UserListItem,
} from '@helpdesk/shared';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { isAPIError } from 'better-auth/api';
import type { Auth } from '../auth/auth.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** The ban fields better-auth's admin plugin keeps on a user. */
interface BanFields {
  banned: boolean | null;
  banExpires: Date | null;
}

/**
 * A user is deactivated while they are banned. A ban with an expiry that has
 * passed no longer counts: better-auth lifts it at the next sign-in.
 */
export function userStatus(
  { banned, banExpires }: BanFields,
  now: Date,
): UserStatus {
  const isBanned = !!banned && (!banExpires || banExpires > now);
  return isBanned ? UserStatus.Deactivated : UserStatus.Active;
}

/** The columns a `UserListItem` is built from. */
const listItemSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  image: true,
  banned: true,
  banExpires: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type ListItemRow = Prisma.UserGetPayload<{ select: typeof listItemSelect }>;

function toListItem(
  { banned, banExpires, createdAt, ...user }: ListItemRow,
  now: Date,
): UserListItem {
  return {
    ...user,
    status: userStatus({ banned, banExpires }, now),
    createdAt: createdAt.toISOString(),
  };
}

/** better-auth's error when the email is taken, or the unique constraint. */
function isDuplicateEmail(error: unknown): boolean {
  if (isAPIError(error)) {
    const code = (error.body as { code?: string } | undefined)?.code;
    return code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL';
  }
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/** Prisma's error when `update` finds no row with the given id. */
function isNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  );
}

/** better-auth's provider id for email-and-password accounts. */
const CREDENTIAL_PROVIDER = 'credential';

@Injectable()
export class UsersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuthService) private readonly auth: AuthService<Auth>,
  ) {}

  /**
   * Every user that isn't deleted, sorted by name (then email), with only the
   * listed fields.
   */
  async list(now = new Date()): Promise<UserListItem[]> {
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null },
      select: listItemSelect,
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
    });
    return users.map((user) => toListItem(user, now));
  }

  /**
   * Creates an agent with a credential account (the initial password),
   * through better-auth's admin plugin so the password is hashed and stored
   * the way sign-in expects. Called without request headers: the controller
   * has already checked that the caller is an admin. Throws
   * `ConflictException` when the email is taken.
   */
  async create(
    { name, email, password }: CreateUserInput,
    now = new Date(),
  ): Promise<UserListItem> {
    let id: string;
    try {
      ({
        user: { id },
      } = await this.auth.api.createUser({
        body: { name, email, password, role: UserRole.Agent },
      }));
    } catch (error) {
      if (isDuplicateEmail(error)) {
        throw new ConflictException('A user with this email already exists.');
      }
      throw error;
    }
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: listItemSelect,
    });
    return toListItem(user, now);
  }

  /**
   * Updates a user's name and email and, when `password` is given, their
   * password; without it the password is left as it is. The password is
   * hashed with better-auth's configured hasher, and the user row and the
   * credential account are written in one transaction, so a rejected email
   * never leaves a changed password behind. Throws `NotFoundException` for an
   * unknown or deleted id and `ConflictException` when the email belongs to someone else.
   */
  async update(
    id: string,
    { name, email, password }: UpdateUserInput,
    now = new Date(),
  ): Promise<UserListItem> {
    const passwordHash = password
      ? await (await this.auth.instance.$context).password.hash(password)
      : undefined;
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.user.update({
          // A deleted user can't be edited: it answers 404 like a missing one.
          where: { id, deletedAt: null },
          data: { name, email },
          select: listItemSelect,
        });
        if (passwordHash) {
          const { count } = await tx.account.updateMany({
            where: { userId: id, providerId: CREDENTIAL_PROVIDER },
            data: { password: passwordHash },
          });
          // A user without a password yet (e.g. created another way) gets a
          // credential account, as better-auth's own set-password does.
          if (count === 0) {
            await tx.account.create({
              data: {
                id: randomUUID(),
                userId: id,
                accountId: id,
                providerId: CREDENTIAL_PROVIDER,
                password: passwordHash,
              },
            });
          }
        }
        return updated;
      });
      return toListItem(user, now);
    } catch (error) {
      if (isNotFound(error)) throw new NotFoundException('User not found.');
      if (isDuplicateEmail(error)) {
        throw new ConflictException('A user with this email already exists.');
      }
      throw error;
    }
  }

  /**
   * Soft-deletes an agent: sets `deletedAt`, ends their sessions and puts
   * their open and resolved tickets back in the shared queue (closed tickets
   * keep them as assignee, for the record), in one transaction. The row stays (the email stays taken). Admins can't be
   * deleted: the role check is part of the update, so a concurrent role
   * change can't slip past it. Throws `NotFoundException` for an unknown or
   * already deleted id and `ForbiddenException` for an admin.
   */
  async delete(id: string, now = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id, deletedAt: null, role: { not: UserRole.Admin } },
        data: { deletedAt: now },
      });
      if (count === 0) {
        const user = await tx.user.findUnique({
          where: { id },
          select: { role: true, deletedAt: true },
        });
        if (user && !user.deletedAt && user.role === UserRole.Admin) {
          throw new ForbiddenException('Admins cannot be deleted.');
        }
        throw new NotFoundException('User not found.');
      }
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.ticket.updateMany({
        where: { assigneeId: id, status: { not: TicketStatus.Closed } },
        data: { assigneeId: null },
      });
    });
  }
}
