// Deleting a user: on /users each agent's row has a trash button that opens a
// confirmation alertdialog, and DELETE /api/users/:id soft-deletes the user
// (they leave the list, their sessions end and they can no longer sign in).
// Admins can't be deleted. Every test deletes throwaway users it creates
// itself, never the seeded admin or agents. The dialog's states (pending,
// error messages) are covered by the web unit tests, the status codes in
// detail by the API e2e tests.
import { randomUUID } from 'node:crypto';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
  type Request,
} from '@playwright/test';
import {
  ADMIN_USER,
  AGENT,
  ORIGIN_HEADER,
  createUser,
  loginHeading,
  signInViaApi,
  submitLoginForm,
  type Credentials,
} from '../helpers/auth.ts';
import {
  fetchUserList,
  openUsersPage,
  searchUsers,
  userRow,
} from '../helpers/users.ts';

/** A tag unique to this test, put in names so a search finds only its users. */
function uniqueTag(): string {
  return randomUUID().slice(0, 8);
}

type NamedUser = { name: string; email: string };

function dialogOf(page: Page, user: NamedUser) {
  return page.getByRole('alertdialog', { name: `Delete ${user.name}?` });
}

function deleteButton(page: Page, user: NamedUser) {
  return userRow(page, user.email).getByRole('button', {
    name: `Delete ${user.name}`,
  });
}

/** Opens the confirmation from the user's row (the row must be visible). */
async function openDeleteDialog(page: Page, user: NamedUser): Promise<void> {
  await deleteButton(page, user).click();
  await expect(dialogOf(page, user)).toBeVisible();
  await expect(dialogOf(page, user)).toHaveAccessibleDescription(
    `${user.name} (${user.email}) will be signed out and will no longer be able to sign in. They will be removed from the user list.`,
  );
}

/** Records every DELETE /api/users/:id the page sends. */
function trackDeleteRequests(page: Page): Request[] {
  const requests: Request[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'DELETE' &&
      new URL(request.url()).pathname.startsWith('/api/users/')
    ) {
      requests.push(request);
    }
  });
  return requests;
}

/** Tries to sign in and returns the response's status and body. */
async function trySignIn(
  request: APIRequestContext,
  { email, password }: Credentials,
): Promise<{ status: number; body: unknown }> {
  const response = await request.post('/api/auth/sign-in/email', {
    data: { email, password },
    headers: ORIGIN_HEADER,
  });
  return { status: response.status(), body: await response.json() };
}

/** Whether GET /api/users lists the user (`request` must be an admin). */
async function isListed(
  request: APIRequestContext,
  id: string,
): Promise<boolean> {
  return (await fetchUserList(request)).some((user) => user.id === id);
}

test.describe('deleting a user on /users', () => {
  test.beforeEach(async ({ page }) => {
    await signInViaApi(page.request, ADMIN_USER);
  });

  test('an admin deletes an agent, who leaves the list and can no longer sign in', async ({
    page,
    browser,
  }, testInfo) => {
    const tag = uniqueTag();
    const user = await createUser(page.request, testInfo, {
      name: `Delete ${tag} Target`,
      emailPrefix: 'delete-target',
    });
    // Matches the same search, so the filtered table isn't empty afterwards.
    const bystander = await createUser(page.request, testInfo, {
      name: `Delete ${tag} Bystander`,
      emailPrefix: 'delete-bystander',
    });
    const requests = trackDeleteRequests(page);
    await openUsersPage(page);
    await searchUsers(page, tag);

    await openDeleteDialog(page, user);
    await dialogOf(page, user)
      .getByRole('button', { name: 'Delete user' })
      .click();

    await expect(dialogOf(page, user)).toHaveCount(0);
    expect(requests).toHaveLength(1);
    expect(new URL(requests[0]!.url()).pathname).toBe(`/api/users/${user.id}`);
    // The table refetched: the row is gone, the other user stays.
    await expect(userRow(page, user.email)).toHaveCount(0);
    await expect(userRow(page, bystander.email)).toBeVisible();

    // Persisted: gone after a reload and from the API's list.
    await page.reload();
    await searchUsers(page, tag);
    await expect(userRow(page, bystander.email)).toBeVisible();
    await expect(userRow(page, user.email)).toHaveCount(0);
    expect(await isListed(page.request, user.id)).toBe(false);
    expect(await isListed(page.request, bystander.id)).toBe(true);

    // The deleted agent can't sign in, and gets the same answer as a wrong
    // password (a separate context, without the admin's cookie).
    const context = await browser.newContext();
    try {
      const deleted = await trySignIn(context.request, user);
      const wrongPassword = await trySignIn(context.request, {
        email: bystander.email,
        password: 'not-the-password-123',
      });
      expect(deleted.status).toBe(401);
      expect(wrongPassword.status).toBe(401);
      expect(deleted.body).toEqual(wrongPassword.body);

      const userPage = await context.newPage();
      await userPage.goto('/login');
      await submitLoginForm(userPage, user);
      await expect(
        userPage
          .getByRole('alert')
          .filter({ hasText: 'Invalid email or password.' }),
      ).toBeVisible();
      await expect(userPage).toHaveURL(/\/login$/);
      expect((await userPage.request.get('/api/users/me')).status()).toBe(401);
    } finally {
      await context.close();
    }
  });

  test('a signed-in agent is signed out once an admin deletes them', async ({
    page,
    browser,
  }, testInfo) => {
    const tag = uniqueTag();
    const user = await createUser(page.request, testInfo, {
      name: `Signed In ${tag} Agent`,
      emailPrefix: 'delete-signed-in',
    });

    // The agent, in their own browser.
    const context = await browser.newContext();
    try {
      const agentPage = await context.newPage();
      await signInViaApi(agentPage.request, user);
      await agentPage.goto('/');
      await expect(
        agentPage.getByRole('heading', { name: `Welcome, ${user.name}` }),
      ).toBeVisible();

      await openUsersPage(page);
      await searchUsers(page, tag);
      await openDeleteDialog(page, user);
      await dialogOf(page, user)
        .getByRole('button', { name: 'Delete user' })
        .click();
      await expect(dialogOf(page, user)).toHaveCount(0);
      await expect(userRow(page, user.email)).toHaveCount(0);

      // Their next page load finds no session.
      await agentPage.goto('/account');
      await expect(agentPage).toHaveURL(/\/login$/);
      await expect(loginHeading(agentPage)).toBeVisible();
      expect((await agentPage.request.get('/api/users/me')).status()).toBe(401);
    } finally {
      await context.close();
    }
  });

  test('Cancel and Escape keep the user and return focus to the trash button', async ({
    page,
  }, testInfo) => {
    const tag = uniqueTag();
    const user = await createUser(page.request, testInfo, {
      name: `Cancel ${tag} Delete`,
      emailPrefix: 'delete-cancel',
    });
    const requests = trackDeleteRequests(page);
    await openUsersPage(page);
    await searchUsers(page, tag);

    await openDeleteDialog(page, user);
    await dialogOf(page, user).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialogOf(page, user)).toHaveCount(0);
    await expect(deleteButton(page, user)).toBeFocused();

    await openDeleteDialog(page, user);
    await page.keyboard.press('Escape');
    await expect(dialogOf(page, user)).toHaveCount(0);
    await expect(deleteButton(page, user)).toBeFocused();

    expect(requests).toHaveLength(0);
    await page.reload();
    await searchUsers(page, tag);
    await expect(userRow(page, user.email)).toBeVisible();
    expect(await isListed(page.request, user.id)).toBe(true);
  });

  test('admin rows, the signed-in admin included, have no delete button', async ({
    page,
  }, testInfo) => {
    const tag = uniqueTag();
    const otherAdmin = await createUser(page.request, testInfo, {
      name: `Admin ${tag} Other`,
      emailPrefix: 'delete-admin',
      role: 'admin',
    });
    const agent = await createUser(page.request, testInfo, {
      name: `Agent ${tag} Row`,
      emailPrefix: 'delete-agent-row',
    });
    await openUsersPage(page);

    for (const admin of [ADMIN_USER, otherAdmin]) {
      await searchUsers(page, admin.email);
      const row = userRow(page, admin.email);
      await expect(
        row.getByRole('button', { name: `Edit ${admin.name}` }),
      ).toBeVisible();
      await expect(row.getByRole('button', { name: /^Delete / })).toHaveCount(
        0,
      );
    }

    // An agent's row has both buttons.
    await searchUsers(page, agent.email);
    await expect(
      userRow(page, agent.email).getByRole('button', {
        name: `Edit ${agent.name}`,
      }),
    ).toBeVisible();
    await expect(deleteButton(page, agent)).toBeVisible();
  });
});

test.describe('DELETE /api/users/:id', () => {
  test('answers 204 for an admin; the user then answers 404 and keeps their email taken', async ({
    request,
  }, testInfo) => {
    await signInViaApi(request, ADMIN_USER);
    const user = await createUser(request, testInfo, {
      emailPrefix: 'api-delete',
    });

    const response = await request.delete(`/api/users/${user.id}`);
    expect(response.status()).toBe(204);
    expect(await isListed(request, user.id)).toBe(false);

    expect((await request.delete(`/api/users/${user.id}`)).status()).toBe(404);
    expect((await request.delete(`/api/users/${randomUUID()}`)).status()).toBe(
      404,
    );
    const patch = await request.patch(`/api/users/${user.id}`, {
      data: { name: 'Edited After Delete', email: user.email },
    });
    expect(patch.status()).toBe(404);
    const recreate = await request.post('/api/users', {
      data: {
        name: 'Same Email Again',
        email: user.email,
        password: `pw-${randomUUID()}`,
      },
    });
    expect(recreate.status()).toBe(409);
  });

  test('refuses to delete an admin with 403 and keeps them', async ({
    request,
  }, testInfo) => {
    await signInViaApi(request, ADMIN_USER);
    const admin = await createUser(request, testInfo, {
      name: 'Undeletable Admin',
      emailPrefix: 'api-delete-admin',
      role: 'admin',
    });

    const response = await request.delete(`/api/users/${admin.id}`);
    expect(response.status()).toBe(403);
    expect(await isListed(request, admin.id)).toBe(true);
    expect((await trySignIn(request, admin)).status).toBe(200);
  });

  test('refuses an agent with 403 and deletes nothing', async ({
    page,
    request,
  }, testInfo) => {
    await signInViaApi(request, ADMIN_USER);
    const user = await createUser(request, testInfo, {
      emailPrefix: 'api-delete-by-agent',
    });

    await signInViaApi(page.request, AGENT);
    const response = await page.request.delete(`/api/users/${user.id}`);
    expect(response.status()).toBe(403);

    expect(await isListed(request, user.id)).toBe(true);
  });

  test('refuses a request without a session with 401', async ({
    playwright,
  }, testInfo) => {
    const signedOut = await playwright.request.newContext({
      baseURL: testInfo.project.use.baseURL,
    });
    try {
      const response = await signedOut.delete(`/api/users/${randomUUID()}`);
      expect(response.status()).toBe(401);
    } finally {
      await signedOut.dispose();
    }
  });
});
