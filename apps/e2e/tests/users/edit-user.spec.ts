// Editing a user: on /users each row's pencil button opens the "Edit user"
// dialog, and PATCH /api/users/:id saves the name, the email and, when one is
// typed, a new password. Every test edits throwaway users it creates itself,
// never the seeded admin or agents. The dialog's states (validation, errors,
// pending) are covered by the web unit tests; the /users route guard by
// tests/auth/route-guards.spec.ts.
import { randomUUID } from 'node:crypto';
import { UserRole, UserStatus } from '@helpdesk/shared';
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
  signInViaApi,
  uniqueEmail,
  type Credentials,
  type TestUser,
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

function dialogOf(page: Page) {
  return page.getByRole('dialog', { name: 'Edit user' });
}

/** The form field (label, input and error) labelled `label`. */
function fieldOf(page: Page, label: string) {
  return dialogOf(page)
    .getByRole('group')
    .filter({ has: page.getByLabel(label, { exact: true }) });
}

function input(page: Page, label: 'Name' | 'Email' | 'Password') {
  return dialogOf(page).getByLabel(label, { exact: true });
}

function editButton(page: Page, user: { name: string; email: string }) {
  return userRow(page, user.email).getByRole('button', {
    name: `Edit ${user.name}`,
  });
}

function saveButton(page: Page) {
  return dialogOf(page).getByRole('button', { name: 'Save changes' });
}

/** Opens the edit dialog from the user's row (the row must be visible). */
async function openEditDialog(
  page: Page,
  user: { name: string; email: string },
): Promise<void> {
  await editButton(page, user).click();
  await expect(dialogOf(page)).toBeVisible();
  await expect(dialogOf(page)).toContainText(
    `Change ${user.name}’s details or set a new password.`,
  );
}

/** Records every PATCH /api/users/:id the page sends. */
function trackUpdateRequests(page: Page): Request[] {
  const requests: Request[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'PATCH' &&
      new URL(request.url()).pathname.startsWith('/api/users/')
    ) {
      requests.push(request);
    }
  });
  return requests;
}

/**
 * Tries to sign in, in its own request context, and returns the status
 * (200 on success, 401 for wrong credentials).
 */
async function signInStatus(
  request: APIRequestContext,
  { email, password }: Credentials,
): Promise<number> {
  const response = await request.post('/api/auth/sign-in/email', {
    data: { email, password },
    headers: ORIGIN_HEADER,
  });
  return response.status();
}

/** The user as GET /api/users lists it (`request` must be an admin). */
async function listedUser(request: APIRequestContext, id: string) {
  return (await fetchUserList(request)).find((user) => user.id === id);
}

test.describe('editing a user on /users', () => {
  test.beforeEach(async ({ page }) => {
    await signInViaApi(page.request, ADMIN_USER);
  });

  test('an admin changes a name and email; the user keeps their password and signs in at the new email', async ({
    page,
    playwright,
  }, testInfo) => {
    const tag = uniqueTag();
    const user = await createUser(page.request, testInfo, {
      name: `Edit ${tag} Before`,
      emailPrefix: 'edit-before',
    });
    const updated = {
      name: `Edit ${tag} After`,
      email: uniqueEmail(testInfo, 'edit-after'),
    };
    const requests = trackUpdateRequests(page);
    await openUsersPage(page);
    await searchUsers(page, tag);

    await openEditDialog(page, user);
    await expect(input(page, 'Name')).toHaveValue(user.name);
    await expect(input(page, 'Email')).toHaveValue(user.email);
    await expect(input(page, 'Password')).toHaveValue('');
    await expect(input(page, 'Password')).toHaveAccessibleDescription(
      'Leave blank to keep the current password.',
    );

    // Padded and in capitals: the API trims and lowercases the email.
    await input(page, 'Name').fill(`  ${updated.name}  `);
    await input(page, 'Email').fill(`  ${updated.email.toUpperCase()}  `);
    await saveButton(page).click();

    await expect(dialogOf(page)).toHaveCount(0);
    expect(requests).toHaveLength(1);
    // The table refetched: the row shows the new values...
    const row = userRow(page, updated.email);
    await expect(row.getByText(updated.name, { exact: true })).toBeVisible();
    await expect(userRow(page, user.email)).toHaveCount(0);
    // ...and focus is back on the row's pencil button.
    await expect(editButton(page, updated)).toBeFocused();

    // Persisted: after a reload and in the API's list, with role and status
    // unchanged.
    await page.reload();
    await searchUsers(page, tag);
    await expect(
      userRow(page, updated.email).getByText(updated.name, { exact: true }),
    ).toBeVisible();
    expect(await listedUser(page.request, user.id)).toMatchObject({
      name: updated.name,
      email: updated.email,
      role: UserRole.Agent,
      status: UserStatus.Active,
    });

    // The old password still works, at the new email only.
    const signedOut = await playwright.request.newContext({
      baseURL: testInfo.project.use.baseURL,
    });
    try {
      expect(
        await signInStatus(signedOut, {
          email: updated.email,
          password: user.password,
        }),
      ).toBe(200);
      expect(await signInStatus(signedOut, user)).toBe(401);
    } finally {
      await signedOut.dispose();
    }
  });

  test('an admin sets a new password; the user signs in with it and no longer with the old one', async ({
    page,
    browser,
  }, testInfo) => {
    const tag = uniqueTag();
    const user = await createUser(page.request, testInfo, {
      name: `Password ${tag} User`,
      emailPrefix: 'edit-password',
    });
    const newPassword = `new-pw-${randomUUID()}`;
    await openUsersPage(page);
    await searchUsers(page, tag);

    await openEditDialog(page, user);
    await input(page, 'Password').fill(newPassword);
    await saveButton(page).click();
    await expect(dialogOf(page)).toHaveCount(0);
    // Name and email are untouched.
    await expect(
      userRow(page, user.email).getByText(user.name, { exact: true }),
    ).toBeVisible();

    // A separate browser context: signed out, without the admin's cookie.
    const context = await browser.newContext();
    try {
      expect(await signInStatus(context.request, user)).toBe(401);
      expect(
        await signInStatus(context.request, {
          email: user.email,
          password: newPassword,
        }),
      ).toBe(200);
      const userPage = await context.newPage();
      await userPage.goto('/');
      await expect(
        userPage.getByRole('heading', { name: `Welcome, ${user.name}` }),
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('a taken email shows an error under Email, keeps the dialog open and changes nothing', async ({
    page,
    request,
  }, testInfo) => {
    const tag = uniqueTag();
    const user = await createUser(page.request, testInfo, {
      name: `Taken ${tag} Editing`,
      emailPrefix: 'edit-taken',
    });
    const other = await createUser(page.request, testInfo, {
      name: `Taken ${tag} Other`,
      emailPrefix: 'edit-other',
    });
    await openUsersPage(page);
    await searchUsers(page, tag);

    await openEditDialog(page, user);
    await input(page, 'Name').fill(`Taken ${tag} Renamed`);
    // Different case: still the other user's email.
    await input(page, 'Email').fill(other.email.toUpperCase());
    await input(page, 'Password').fill(`new-pw-${randomUUID()}`);
    await saveButton(page).click();

    await expect(fieldOf(page, 'Email').getByRole('alert')).toHaveText(
      'A user with this email already exists.',
    );
    await expect(input(page, 'Email')).toHaveAttribute('aria-invalid', 'true');
    await expect(dialogOf(page)).toBeVisible();
    await expect(saveButton(page)).toBeEnabled();

    // Nothing changed: not the name, the email, or the password.
    expect(await listedUser(page.request, user.id)).toMatchObject({
      name: user.name,
      email: user.email,
    });
    expect(await listedUser(page.request, other.id)).toMatchObject({
      name: other.name,
      email: other.email,
    });
    expect(await signInStatus(request, user)).toBe(200);
  });

  test('Cancel and Escape discard the changes, and reopening shows the current data', async ({
    page,
  }, testInfo) => {
    const tag = uniqueTag();
    const user = await createUser(page.request, testInfo, {
      name: `Cancel ${tag} User`,
      emailPrefix: 'edit-cancel',
    });
    const requests = trackUpdateRequests(page);
    await openUsersPage(page);
    await searchUsers(page, tag);

    await openEditDialog(page, user);
    await input(page, 'Name').fill(`Cancel ${tag} Changed`);
    await input(page, 'Password').fill('discarded-password');
    await dialogOf(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialogOf(page)).toHaveCount(0);
    await expect(editButton(page, user)).toBeFocused();

    await openEditDialog(page, user);
    await expect(input(page, 'Name')).toHaveValue(user.name);
    await expect(input(page, 'Password')).toHaveValue('');
    await input(page, 'Email').fill(uniqueEmail(testInfo, 'discarded'));
    await page.keyboard.press('Escape');
    await expect(dialogOf(page)).toHaveCount(0);

    await openEditDialog(page, user);
    await expect(input(page, 'Email')).toHaveValue(user.email);
    await page.keyboard.press('Escape');
    await expect(dialogOf(page)).toHaveCount(0);

    expect(requests).toHaveLength(0);
    expect(await listedUser(page.request, user.id)).toMatchObject({
      name: user.name,
      email: user.email,
    });
  });
});

test.describe('PATCH /api/users/:id', () => {
  test('updates the user for an admin and answers 200 with the list item', async ({
    request,
  }, testInfo) => {
    await signInViaApi(request, ADMIN_USER);
    const user = await createUser(request, testInfo, { emailPrefix: 'patch' });
    const email = uniqueEmail(testInfo, 'patched');

    const response = await request.patch(`/api/users/${user.id}`, {
      data: { name: 'Patched Agent', email, password: '' },
    });

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      user: expect.objectContaining({
        id: user.id,
        name: 'Patched Agent',
        email,
        role: UserRole.Agent,
        status: UserStatus.Active,
      }),
    });
  });

  test('answers 400 for an invalid body, 404 for an unknown id and 409 for a taken email', async ({
    request,
  }, testInfo) => {
    await signInViaApi(request, ADMIN_USER);
    const user = await createUser(request, testInfo, { emailPrefix: 'patch' });
    const other = await createUser(request, testInfo, { emailPrefix: 'patch' });

    const invalid = await request.patch(`/api/users/${user.id}`, {
      data: { name: 'ab', email: 'not-an-email', password: '1234567' },
    });
    expect(invalid.status()).toBe(400);

    const unknown = await request.patch(`/api/users/${randomUUID()}`, {
      data: { name: 'Nobody Here', email: uniqueEmail(testInfo, 'nobody') },
    });
    expect(unknown.status()).toBe(404);

    const taken = await request.patch(`/api/users/${user.id}`, {
      data: { name: user.name, email: other.email },
    });
    expect(taken.status()).toBe(409);

    expect(await listedUser(request, user.id)).toMatchObject({
      name: user.name,
      email: user.email,
    });
  });

  test('refuses an agent with 403 and changes nothing', async ({
    page,
    request,
  }, testInfo) => {
    await signInViaApi(request, ADMIN_USER);
    const user: TestUser = await createUser(request, testInfo, {
      name: 'Untouched Agent',
      emailPrefix: 'patch-forbidden',
    });

    await signInViaApi(page.request, AGENT);
    const response = await page.request.patch(`/api/users/${user.id}`, {
      data: {
        name: 'Changed By Agent',
        email: uniqueEmail(testInfo, 'by-agent'),
        password: `pw-${randomUUID()}`,
      },
    });
    expect(response.status()).toBe(403);

    expect(await listedUser(request, user.id)).toMatchObject({
      name: user.name,
      email: user.email,
    });
  });

  test('refuses a request without a session with 401', async ({
    playwright,
  }, testInfo) => {
    const signedOut = await playwright.request.newContext({
      baseURL: testInfo.project.use.baseURL,
    });
    try {
      const response = await signedOut.patch(`/api/users/${randomUUID()}`, {
        data: { name: 'No Session', email: uniqueEmail(testInfo, 'anon') },
      });
      expect(response.status()).toBe(401);
    } finally {
      await signedOut.dispose();
    }
  });
});
