import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  UserRole,
  UserStatus,
  type CreateUserInput,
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

@Injectable()
export class UsersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuthService) private readonly auth: AuthService<Auth>,
  ) {}

  /** Every user, sorted by name (then email), with only the listed fields. */
  async list(now = new Date()): Promise<UserListItem[]> {
    const users = await this.prisma.user.findMany({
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
}
