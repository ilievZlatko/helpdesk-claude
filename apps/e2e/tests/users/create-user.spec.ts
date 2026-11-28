// Creating a user: on /users the admin opens the "New user" dialog, and
// POST /api/users creates an agent who can sign in with the initial password.
// The /users route guard is covered in tests/auth/route-guards.spec.ts.
import { randomUUID } from 'node:crypto';
import { UserRole, UserStatus } from '@helpdesk/shared';
import { expect, test, type Page, type Request } from '@playwright/test';
import {
  ADMIN_USER,
  AGENT,
  createAgent,
  findUsersByEmail,
  loginHeading,
  signInViaApi,
  submitLoginForm,
  uniqueEmail,
} from '../helpers/auth.ts';
import {
  fetchUserList,
  openUsersPage,
  searchUsers,
  userRow,
} from '../helpers/users.ts';

type NewUser = { name: string; email: string; password: string };

function newUser(testInfo: Parameters<typeof uniqueEmail>[0]): NewUser {
  return {
    name: `New Agent ${randomUUID().slice(0, 8)}`,
    email: uniqueEmail(testInfo, 'new-agent'),
    password: `pw-${randomUUID()}`,
  };
}

function dialogOf(page: Page) {
  return page.getByRole('dialog', { name: 'New user' });
}

/** The form field (label, input and error) labelled `label`. */
function fieldOf(page: Page, label: string) {
  return dialogOf(page)
    .getByRole('group')
    .filter({ has: page.getByLabel(label, { exact: true }) });
}

async function openDialog(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New user' }).click();
  await expect(dialogOf(page)).toBeVisible();
}

async function fillForm(
  page: Page,
  { name, email, password }: NewUser,
): Promise<void> {
  const dialog = dialogOf(page);
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByLabel('Email', { exact: true }).fill(email);
  await dialog.getByLabel('Password', { exact: true }).fill(password);
}

function createButton(page: Page) {
  return dialogOf(page).getByRole('button', { name: 'Create user' });
}

/** Records every POST /api/users the page sends. */
function trackCreateRequests(page: Page): Request[] {
  const requests: Request[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/users'
    ) {
      requests.push(request);
    }
  });
  return requests;
}

/** A badge in a row: exact text, so "Agent" doesn't match "New Agent …". */
function badge(page: Page, email: string, label: string) {
  return userRow(page, email)
    .getByText(label, { exact: true })
    .filter({ visible: true });
}

test.describe('creating a user on /users', () => {
  test.beforeEach(async ({ page }) => {
    await signInViaApi(page.request, ADMIN_USER);
    await openUsersPage(page);
  });

  test('an admin creates an agent, who then appears in the list as an active agent', async ({
    page,
  }, testInfo) => {
    const user = newUser(testInfo);
    // Typed in mixed case: the API stores emails lowercased.
    await openDialog(page);
    await fillForm(page, { ...user, email: user.email.toUpperCase() });
    await createButton(page).click();

    await expect(dialogOf(page)).toHaveCount(0);
    // 10 rows per page, sorted by name: search for the new user.
    await searchUsers(page, user.email);
    const row = userRow(page, user.email);
    await expect(row).toHaveCount(1);
    await expect(row.getByText(user.name, { exact: true })).toBeVisible();
    await expect(badge(page, user.email, 'Agent')).toHaveCount(1);
    await expect(badge(page, user.email, 'Active')).toHaveCount(1);

    // Persisted: still there after a reload, and in the API's list.
    await page.reload();
    await searchUsers(page, user.email);
    await expect(userRow(page, user.email)).toHaveCount(1);
    expect(await fetchUserList(page.request)).toContainEqual(
      expect.objectContaining({
        name: user.name,
        email: user.email,
        role: UserRole.Agent,
        status: UserStatus.Active,
      }),
    );
  });

  test('the new user can sign in with the password the admin set', async ({
    page,
    browser,
  }, testInfo) => {
    const user = newUser(testInfo);
    await openDialog(page);
    await fillForm(page, user);
    await createButton(page).click();
    await expect(dialogOf(page)).toHaveCount(0);
    await searchUsers(page, user.email);
    await expect(userRow(page, user.email)).toHaveCount(1);

    // A separate browser context: signed out, without the admin's cookie.
    const context = await browser.newContext();
    try {
      const agentPage = await context.newPage();
      await agentPage.goto('/login');
      await expect(loginHeading(agentPage)).toBeVisible();
      await submitLoginForm(agentPage, user);

      await expect(agentPage).toHaveURL(/\/$/);
      await expect(
        agentPage.getByRole('heading', { name: `Welcome, ${user.name}` }),
      ).toBeVisible();
      // An agent: no link to the admin's user list.
      await expect(
        agentPage
          .getByRole('navigation', { name: 'Main' })
          .getByRole('link', { name: 'Users' }),
      ).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test('invalid values show field errors and are not submitted', async ({
    page,
  }, testInfo) => {
    const requests = trackCreateRequests(page);
    await openDialog(page);

    // Empty form.
    await createButton(page).click();
    await expect(fieldOf(page, 'Name').getByRole('alert')).toHaveText(
      'Name must be at least 3 characters',
    );
    await expect(fieldOf(page, 'Email').getByRole('alert')).toHaveText(
      'Enter a valid email address',
    );
    await expect(fieldOf(page, 'Password').getByRole('alert')).toHaveText(
      'Password must be at least 8 characters',
    );
    await expect(
      dialogOf(page).getByLabel('Name', { exact: true }),
    ).toHaveAttribute('aria-invalid', 'true');

    // Too short after trimming, not an email, one character short.
    const email = uniqueEmail(testInfo, 'invalid').replace('@', '-at-');
    await fillForm(page, { name: '  ab  ', email, password: '1234567' });
    await createButton(page).click();
    await expect(fieldOf(page, 'Name').getByRole('alert')).toHaveText(
      'Name must be at least 3 characters',
    );
    await expect(fieldOf(page, 'Email').getByRole('alert')).toHaveText(
      'Enter a valid email address',
    );
    await expect(fieldOf(page, 'Password').getByRole('alert')).toHaveText(
      'Password must be at least 8 characters',
    );

    await expect(dialogOf(page)).toBeVisible();
    expect(requests).toHaveLength(0);
    expect(
      await findUsersByEmail(page.request, email.toLowerCase()),
    ).toHaveLength(0);
  });

  test('a taken email shows an error under Email and keeps the dialog open until it is changed', async ({
    page,
  }, testInfo) => {
    const existing = await createAgent(page.request, testInfo);
    const user = newUser(testInfo);
    await openDialog(page);
    // Different case: still the same email.
    await fillForm(page, { ...user, email: existing.email.toUpperCase() });
    await createButton(page).click();

    await expect(fieldOf(page, 'Email').getByRole('alert')).toHaveText(
      'A user with this email already exists.',
    );
    await expect(dialogOf(page)).toBeVisible();
    await expect(
      dialogOf(page).getByLabel('Name', { exact: true }),
    ).toHaveValue(user.name);
    await expect(
      dialogOf(page).getByText('Could not create the user. Please try again.'),
    ).toHaveCount(0);
    expect(await findUsersByEmail(page.request, existing.email)).toHaveLength(
      1,
    );

    // With a free email, the same form goes through.
    await dialogOf(page).getByLabel('Email', { exact: true }).fill(user.email);
    await createButton(page).click();
    await expect(dialogOf(page)).toHaveCount(0);
    await searchUsers(page, user.email);
    await expect(userRow(page, user.email)).toHaveCount(1);
  });

  test('Cancel closes the dialog, creates nothing and clears the form', async ({
    page,
  }, testInfo) => {
    const requests = trackCreateRequests(page);
    const user = newUser(testInfo);
    await openDialog(page);
    // Leave a validation error showing too, to check that it is cleared.
    await fillForm(page, { ...user, password: 'short' });
    await createButton(page).click();
    await expect(fieldOf(page, 'Password').getByRole('alert')).toBeVisible();

    await dialogOf(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialogOf(page)).toHaveCount(0);
    expect(requests).toHaveLength(0);
    await searchUsers(page, user.email);
    await expect(userRow(page, user.email)).toHaveCount(0);

    await openDialog(page);
    const dialog = dialogOf(page);
    await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue('');
    await expect(dialog.getByLabel('Email', { exact: true })).toHaveValue('');
    await expect(dialog.getByLabel('Password', { exact: true })).toHaveValue(
      '',
    );
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    expect(await findUsersByEmail(page.request, user.email)).toHaveLength(0);
  });
});

test.describe('POST /api/users', () => {
  test('creates an agent for an admin and answers 201 with the user', async ({
    request,
  }, testInfo) => {
    await signInViaApi(request, ADMIN_USER);
    const user = newUser(testInfo);

    const response = await request.post('/api/users', {
      data: { ...user, email: `  ${user.email.toUpperCase()} ` },
    });

    expect(response.status()).toBe(201);
    expect(await response.json()).toMatchObject({
      user: {
        name: user.name,
        email: user.email,
        role: UserRole.Agent,
        status: UserStatus.Active,
      },
    });
  });

  test('answers 409 for a taken email and 400 for an invalid body', async ({
    request,
  }, testInfo) => {
    await signInViaApi(request, ADMIN_USER);
    const existing = await createAgent(request, testInfo);

    const duplicate = await request.post('/api/users', {
      data: { ...newUser(testInfo), email: existing.email },
    });
    expect(duplicate.status()).toBe(409);

    const invalid = newUser(testInfo);
    const badRequest = await request.post('/api/users', {
      data: { ...invalid, password: 'short' },
    });
    expect(badRequest.status()).toBe(400);
    expect(await findUsersByEmail(request, invalid.email)).toHaveLength(0);
  });

  test('refuses an agent with 403 and creates nothing', async ({
    page,
  }, testInfo) => {
    await signInViaApi(page.request, AGENT);
    const user = newUser(testInfo);

    const response = await page.request.post('/api/users', { data: user });

    expect(response.status()).toBe(403);
    // Check as the admin that nothing was created.
    await signInViaApi(page.request, ADMIN_USER);
    expect(await findUsersByEmail(page.request, user.email)).toHaveLength(0);
  });

  test('refuses a request without a session with 401', async ({
    request,
  }, testInfo) => {
    const response = await request.post('/api/users', {
      data: newUser(testInfo),
    });

    expect(response.status()).toBe(401);
  });
});
