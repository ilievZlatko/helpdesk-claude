import { z } from 'zod';

/**
 * User roles. A const object rather than a TS `enum`, so the values are plain
 * string literals that Prisma's `UserRole` and better-auth accept without
 * casts. Must match `enum UserRole` in apps/api/prisma/schema.prisma (a test
 * in apps/api checks this).
 */
export const UserRole = {
  Admin: 'admin',
  Agent: 'agent',
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const userRoleSchema = z.enum(UserRole);

/** Response of `GET /api/users/me`. */
export const currentUserSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.email(),
  role: userRoleSchema,
  image: z.string().nullable(),
});

export type CurrentUser = z.infer<typeof currentUserSchema>;

/**
 * Whether a user can sign in. Stored as better-auth's admin-plugin ban
 * (`user.banned`, optionally until `banExpires`): a deactivated user is a
 * banned one.
 */
export const UserStatus = {
  Active: 'active',
  Deactivated: 'deactivated',
} as const;

export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

export const userStatusSchema = z.enum(UserStatus);

/** One user in the admin's user list (`GET /api/users`). */
export const userListItemSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.email(),
  role: userRoleSchema,
  status: userStatusSchema,
  image: z.string().nullable(),
  /** ISO 8601 timestamp. */
  createdAt: z.iso.datetime(),
});

export type UserListItem = z.infer<typeof userListItemSchema>;

/** Response of `GET /api/users` (admin only), sorted by name. */
export const userListResponseSchema = z.object({
  users: z.array(userListItemSchema),
});

export type UserListResponse = z.infer<typeof userListResponseSchema>;

/** Shortest name and password the admin can give a new user. */
export const USER_NAME_MIN_LENGTH = 3;
export const PASSWORD_MIN_LENGTH = 8;
/** better-auth's default `maxPasswordLength`. */
export const PASSWORD_MAX_LENGTH = 128;

const userNameSchema = z
  .string()
  .trim()
  .min(USER_NAME_MIN_LENGTH, {
    error: `Name must be at least ${USER_NAME_MIN_LENGTH} characters`,
  })
  .max(100, { error: 'Name must be at most 100 characters' });

const userEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter a valid email address' }));

const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, {
    error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  })
  .max(PASSWORD_MAX_LENGTH, {
    error: `Password must be at most ${PASSWORD_MAX_LENGTH} characters`,
  });

/**
 * Body of `POST /api/users` (admin only): a new agent with an initial
 * password. Used by the API to validate the request and by the web form.
 */
export const createUserSchema = z.object({
  name: userNameSchema,
  email: userEmailSchema,
  password: passwordSchema,
});

/** What the form holds (before trimming). */
export type CreateUserFormValues = z.input<typeof createUserSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;

/** Response of `POST /api/users`: the new user, as the list shows it. */
export const createUserResponseSchema = z.object({ user: userListItemSchema });

export type CreateUserResponse = z.infer<typeof createUserResponseSchema>;

/**
 * Body of `PATCH /api/users/:id` (admin only): the user's name and email,
 * and optionally a new password. A missing or empty password leaves the
 * current one unchanged (the edit form sends its empty field as "").
 */
export const updateUserSchema = z.object({
  name: userNameSchema,
  email: userEmailSchema,
  password: z
    .union([z.literal(''), passwordSchema])
    .transform((password) => password || undefined)
    .optional(),
});

/** What the edit form holds (before trimming). */
export type UpdateUserFormValues = z.input<typeof updateUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

/** Response of `PATCH /api/users/:id`: the updated user, as the list shows it. */
export const updateUserResponseSchema = z.object({ user: userListItemSchema });

export type UpdateUserResponse = z.infer<typeof updateUserResponseSchema>;
