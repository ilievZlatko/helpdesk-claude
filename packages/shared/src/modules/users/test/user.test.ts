import {
  UserRole,
  UserStatus,
  createUserSchema,
  updateUserSchema,
  currentUserSchema,
  userListResponseSchema,
  userRoleSchema,
  userStatusSchema,
} from '../user.js';

describe('UserRole', () => {
  it('has the admin and agent roles', () => {
    expect(Object.values(UserRole)).toEqual(['admin', 'agent']);
  });

  it('is what userRoleSchema accepts', () => {
    expect(userRoleSchema.options).toEqual(Object.values(UserRole));
    expect(userRoleSchema.safeParse('superuser').success).toBe(false);
  });
});

describe('currentUserSchema', () => {
  const user = {
    id: 'u_123',
    name: 'Maya Thompson',
    email: 'maya.thompson@example.com',
    role: UserRole.Agent,
    image: null,
  };

  it('accepts a valid current user', () => {
    expect(currentUserSchema.safeParse(user).success).toBe(true);
  });

  it('rejects an unknown role', () => {
    expect(
      currentUserSchema.safeParse({ ...user, role: 'superuser' }).success,
    ).toBe(false);
  });
});

describe('UserStatus', () => {
  it('has the active and deactivated statuses', () => {
    expect(Object.values(UserStatus)).toEqual(['active', 'deactivated']);
    expect(userStatusSchema.options).toEqual(Object.values(UserStatus));
  });
});

describe('userListResponseSchema', () => {
  const user = {
    id: 'u_123',
    name: 'Maya Thompson',
    email: 'maya.thompson@example.com',
    role: UserRole.Agent,
    status: UserStatus.Active,
    image: null,
    createdAt: '2026-11-28T10:00:00.000Z',
  };

  it('accepts a list of users', () => {
    expect(userListResponseSchema.safeParse({ users: [user] }).success).toBe(
      true,
    );
    expect(userListResponseSchema.safeParse({ users: [] }).success).toBe(true);
  });

  it.each([
    ['an unknown status', { status: 'suspended' }],
    ['an unknown role', { role: 'superuser' }],
    ['a createdAt that is not an ISO timestamp', { createdAt: 'yesterday' }],
  ])('rejects %s', (_, change) => {
    expect(
      userListResponseSchema.safeParse({ users: [{ ...user, ...change }] })
        .success,
    ).toBe(false);
  });
});

describe('createUserSchema', () => {
  const input = {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    password: 'correct-horse',
  };

  it('accepts a valid new user', () => {
    expect(createUserSchema.parse(input)).toEqual(input);
  });

  it('trims the name and email and lowercases the email', () => {
    expect(
      createUserSchema.parse({
        ...input,
        name: '  Ada Lovelace ',
        email: ' Ada@Example.COM ',
      }),
    ).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com' });
  });

  it('requires a name of at least 3 characters (after trimming)', () => {
    expect(createUserSchema.safeParse({ ...input, name: 'Al' }).success).toBe(
      false,
    );
    expect(
      createUserSchema.safeParse({ ...input, name: '  Al  ' }).success,
    ).toBe(false);
    expect(createUserSchema.safeParse({ ...input, name: 'Ali' }).success).toBe(
      true,
    );
  });

  it('requires a valid email', () => {
    expect(
      createUserSchema.safeParse({ ...input, email: 'not-an-email' }).success,
    ).toBe(false);
  });

  it('requires a password of 8 to 128 characters', () => {
    const withPassword = (password: string) =>
      createUserSchema.safeParse({ ...input, password }).success;
    expect(withPassword('1234567')).toBe(false);
    expect(withPassword('12345678')).toBe(true);
    expect(withPassword('x'.repeat(128))).toBe(true);
    expect(withPassword('x'.repeat(129))).toBe(false);
  });

  it('rejects missing fields', () => {
    expect(createUserSchema.safeParse({}).success).toBe(false);
  });
});

describe('updateUserSchema', () => {
  const input = { name: 'Ada Lovelace', email: 'ada@example.com' };

  it('trims the name and normalizes the email', () => {
    expect(
      updateUserSchema.parse({
        name: '  Ada Lovelace ',
        email: ' Ada@Example.COM ',
      }),
    ).toEqual({ name: 'Ada Lovelace', email: 'ada@example.com' });
  });

  it('treats a missing or empty password as "unchanged"', () => {
    expect(updateUserSchema.parse(input).password).toBeUndefined();
    expect(
      updateUserSchema.parse({ ...input, password: '' }).password,
    ).toBeUndefined();
  });

  it('keeps a new password of 8 to 128 characters', () => {
    const withPassword = (password: string) =>
      updateUserSchema.safeParse({ ...input, password });
    expect(withPassword('correct-horse').data?.password).toBe('correct-horse');
    expect(withPassword('1234567').success).toBe(false);
    expect(withPassword('x'.repeat(128)).success).toBe(true);
    expect(withPassword('x'.repeat(129)).success).toBe(false);
  });

  it('validates the name and email like createUserSchema', () => {
    expect(updateUserSchema.safeParse({ ...input, name: 'Al' }).success).toBe(
      false,
    );
    expect(
      updateUserSchema.safeParse({ ...input, email: 'not-an-email' }).success,
    ).toBe(false);
    expect(updateUserSchema.safeParse({}).success).toBe(false);
  });
});
