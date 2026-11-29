// Helpers for the admin's user list (/users and GET /api/users).
import { userListResponseSchema, type UserListItem } from '@helpdesk/shared';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** The only fields a list item may have (no ban details, no password). */
export const USER_LIST_FIELDS = [
  'createdAt',
  'email',
  'id',
  'image',
  'name',
  'role',
  'status',
];

/**
 * Parses a `GET /api/users` body with the shared schema, and checks that no
 * item has extra fields (Zod drops unknown keys, so `parse` alone wouldn't
 * notice, e.g., a leaked ban reason).
 */
export function parseUserList(body: unknown): UserListItem[] {
  const { users } = userListResponseSchema.parse(body);
  expect(Object.keys(body as object)).toEqual(['users']);
  for (const user of (body as { users: object[] }).users) {
    expect(Object.keys(user).sort(), JSON.stringify(user)).toEqual(
      USER_LIST_FIELDS,
    );
  }
  return users;
}

/** `GET /api/users` as the signed-in admin, parsed with `parseUserList`. */
export async function fetchUserList(
  request: APIRequestContext,
): Promise<UserListItem[]> {
  const response = await request.get('/api/users');
  expect(response.status(), 'GET /api/users').toBe(200);
  return parseUserList(await response.json());
}

/** The users table on /users. */
export function usersTable(page: Page) {
  return page.getByRole('table');
}

/** The table's body rows (one per user; the header row has no cells). */
export function userRows(page: Page) {
  return usersTable(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell') });
}

/** The row of the user with this email (emails are unique). */
export function userRow(page: Page, email: string) {
  return userRows(page).filter({ hasText: email });
}

/** The emails of the visible rows, top to bottom. */
export async function visibleEmails(page: Page): Promise<string[]> {
  const texts = await userRows(page).allInnerTexts();
  return texts.map((text) => {
    const email = text.split(/\s+/).find((word) => word.includes('@'));
    expect(email, `an email in row "${text}"`).toBeDefined();
    return email as string;
  });
}

/** Opens /users and waits for the table (the page must be signed in as an admin). */
export async function openUsersPage(page: Page): Promise<void> {
  await page.goto('/users');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Users' }),
  ).toBeVisible();
  await expect(usersTable(page)).toBeVisible();
}

/** The columns of the users table, by their header label. */
export type UserColumn = 'User' | 'Role' | 'Status' | 'Created';

export function columnHeader(page: Page, column: UserColumn) {
  return usersTable(page).getByRole('columnheader', { name: column });
}

/** The header button that sorts a column (named with the column label). */
export function sortButton(page: Page, column: UserColumn) {
  return columnHeader(page, column).getByRole('button', {
    name: column,
    exact: true,
  });
}

/** The funnel button in a column header (`data-active` while filtered). */
export function filterButton(page: Page, column: UserColumn) {
  return columnHeader(page, column).getByRole('button', {
    name: `Filter by ${column}`,
  });
}

/** The popover the funnel button opens. */
export function filterPanel(page: Page, column: UserColumn) {
  return page.getByRole('dialog', { name: `Filter by ${column}` });
}

/** Opens a column's filter popover and returns it. */
export async function openFilter(page: Page, column: UserColumn) {
  await filterButton(page, column).click();
  const panel = filterPanel(page, column);
  await expect(panel).toBeVisible();
  return panel;
}

/**
 * Searches the User column (name or email) for `text` and applies it. The
 * table shows 10 rows per page sorted by name, so search for a user before
 * expecting their row to be visible.
 */
export async function searchUsers(page: Page, text: string): Promise<void> {
  const panel = await openFilter(page, 'User');
  await panel.getByRole('searchbox', { name: 'Name or email' }).fill(text);
  await panel.getByRole('button', { name: 'Apply' }).click();
  await expect(panel).toHaveCount(0);
  await expect(filterButton(page, 'User')).toHaveAttribute(
    'data-active',
    'true',
  );
}
