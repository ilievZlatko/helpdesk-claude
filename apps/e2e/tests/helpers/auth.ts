// Sign-in helpers and throwaway users for the e2e tests.
import { randomUUID } from 'node:crypto';
import {
  expect,
  type APIRequestContext,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { ADMIN, SEED_USER_PASSWORD, WEB_URL } from '../../env.ts';

export type Credentials = { email: string; password: string };

/** The seeded admin, with the name the seed gives it. */
export const ADMIN_USER = { ...ADMIN, name: 'Helpdesk Admin' };

/**
 * A seeded agent (first entry of SEED_USERS in apps/api/prisma/seed-users.ts,
 * which can't be imported here: it pulls in the API's sources). Sign in with
 * it, but never change it: other tests rely on it.
 */
export const AGENT = {
  name: 'Maya Thompson',
  email: 'maya.thompson@example.com',
  password: SEED_USER_PASSWORD,
};

/**
 * All seeded agents (SEED_USERS in apps/api/prisma/seed-users.ts, which can't
 * be imported here). Never change them: other tests sign in with them.
 */
export const SEED_AGENTS = [
  AGENT,
  { name: 'Daniel Okafor', email: 'daniel.okafor@example.com' },
  { name: 'Sofia Ramirez', email: 'sofia.ramirez@example.com' },
  { name: 'Liam Chen', email: 'liam.chen@example.com' },
  { name: 'Priya Nair', email: 'priya.nair@example.com' },
] as const;

/**
 * Header for state-changing auth requests. The browser sends it on its own;
 * Playwright's API client doesn't, and better-auth checks it against
 * trustedOrigins (outside NODE_ENV=test).
 */
export const ORIGIN_HEADER = { Origin: WEB_URL };

/** Unique per test, per retry and per repeat. */
export function uniqueEmail(testInfo: TestInfo, prefix = 'user'): string {
  return `${prefix}-${Date.now()}-${testInfo.retry}-${randomUUID().slice(0, 8)}@example.com`;
}

/**
 * Signs in through better-auth's API. With `page.request`, the session cookie
 * is shared with the page, so a following `page.goto()` is signed in.
 */
export async function signInViaApi(
  request: APIRequestContext,
  { email, password }: Credentials,
): Promise<void> {
  const response = await request.post('/api/auth/sign-in/email', {
    data: { email, password },
    headers: ORIGIN_HEADER,
  });
  expect(response.status(), `sign-in as ${email}`).toBe(200);
}

/** The login page's heading: use it to tell that the page is /login. */
export function loginHeading(page: Page) {
  return page.getByRole('heading', { level: 1, name: 'Welcome back' });
}

/** The home page's heading: use it to tell that the page is the dashboard. */
export function homeHeading(page: Page) {
  return page.getByRole('heading', { level: 1, name: 'Dashboard' });
}

/**
 * Checks that the page shows the home page (the dashboard) signed in as the
 * user called `name`: the greeting under the heading uses their first name.
 */
export async function expectHomeOf(page: Page, name: string): Promise<void> {
  const firstName = name.split(' ')[0];
  await expect(homeHeading(page)).toBeVisible();
  await expect(
    page.getByText(`Welcome back, ${firstName}. Here's how support is going.`),
  ).toBeVisible();
}

/** Fills in and submits the login form (the page must be on /login). */
export async function submitLoginForm(
  page: Page,
  { email, password }: Credentials,
): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export type TestUser = Credentials & { id: string; name: string };

export type CreateUserOptions = {
  /** Defaults to "Throwaway Agent". */
  name?: string;
  /** Start of the (unique) email, e.g. "agent" gives agent-…@example.com. */
  emailPrefix?: string;
  /** Defaults to an agent. */
  role?: 'agent' | 'admin';
};

/**
 * Creates a throwaway user (an agent unless `role` says otherwise) through
 * the admin API. `adminRequest` must be signed in as an admin (use the
 * `request` fixture, so the admin's cookie stays out of the page).
 */
export async function createUser(
  adminRequest: APIRequestContext,
  testInfo: TestInfo,
  {
    name = 'Throwaway Agent',
    emailPrefix = 'agent',
    role = 'agent',
  }: CreateUserOptions = {},
): Promise<TestUser> {
  const email = uniqueEmail(testInfo, emailPrefix);
  const password = `pw-${randomUUID()}`;
  const response = await adminRequest.post('/api/auth/admin/create-user', {
    data: { email, password, name, role },
    headers: ORIGIN_HEADER,
  });
  expect(response.status(), `create user ${email}`).toBe(200);
  const { user } = (await response.json()) as { user: { id: string } };
  return { id: user.id, email, password, name };
}

/** Creates a throwaway agent named "Throwaway Agent" (see `createUser`). */
export async function createAgent(
  adminRequest: APIRequestContext,
  testInfo: TestInfo,
): Promise<TestUser> {
  return createUser(adminRequest, testInfo);
}

/** Looks up users by exact email through the admin API (`adminRequest` must be an admin). */
export async function findUsersByEmail(
  adminRequest: APIRequestContext,
  email: string,
): Promise<{ email: string }[]> {
  const response = await adminRequest.get('/api/auth/admin/list-users', {
    params: { searchField: 'email', searchValue: email },
  });
  expect(response.status()).toBe(200);
  const { users } = (await response.json()) as { users: { email: string }[] };
  return users.filter((user) => user.email === email);
}

/**
 * Bans (deactivates) a user through the admin API. Only use it on throwaway
 * users from `createAgent`, never on the seeded ones.
 */
export async function banUser(
  adminRequest: APIRequestContext,
  userId: string,
): Promise<void> {
  const response = await adminRequest.post('/api/auth/admin/ban-user', {
    data: { userId, banReason: 'e2e test' },
    headers: ORIGIN_HEADER,
  });
  expect(response.status(), `ban user ${userId}`).toBe(200);
}
