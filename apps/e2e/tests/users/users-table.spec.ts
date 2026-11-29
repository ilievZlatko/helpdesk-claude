// Sorting, per-column filters and pagination on the admin's user list
// (/users). All three run in the browser on the full list from
// GET /api/users. Other tests add users to the shared database, so each test
// creates its own users with a unique tag in their names and narrows the
// table to them with the User search before checking order or counts.
// Run at the default desktop viewport: Role and Created (and their filters) are
// hidden on small screens.
import { randomUUID } from 'node:crypto';
import { UserStatus, type UserListItem } from '@helpdesk/shared';
import { expect, test, type Page } from '@playwright/test';
import {
  ADMIN_USER,
  banUser,
  createUser,
  signInViaApi,
  type CreateUserOptions,
  type TestUser,
} from '../helpers/auth.ts';
import {
  columnHeader,
  fetchUserList,
  filterButton,
  openFilter,
  openUsersPage,
  searchUsers,
  sortButton,
  userRow,
  userRows,
  usersTable,
  visibleEmails,
  type UserColumn,
} from '../helpers/users.ts';

/** A tag unique to this test (letters and digits only). */
function uniqueTag(): string {
  return `t${randomUUID().replaceAll('-', '').slice(0, 10)}`;
}

/** Creates throwaway users one after another (so their `createdAt` increases). */
async function createUsers(
  page: Page,
  testInfo: Parameters<typeof createUser>[1],
  options: CreateUserOptions[],
): Promise<TestUser[]> {
  const users: TestUser[] = [];
  for (const option of options) {
    users.push(await createUser(page.request, testInfo, option));
  }
  return users;
}

/** Picks `option` in a column's radio filter and applies it. */
async function filterBy(
  page: Page,
  column: UserColumn,
  option: string,
): Promise<void> {
  const panel = await openFilter(page, column);
  await panel.getByRole('radio', { name: option, exact: true }).check();
  await panel.getByRole('button', { name: 'Apply' }).click();
  await expect(panel).toHaveCount(0);
  await expect(filterButton(page, column)).toHaveAttribute(
    'data-active',
    'true',
  );
}

/** The footer's "Showing X–Y of N users" / "No users" line. */
function summary(page: Page) {
  return page.getByText(/^(Showing \d+–\d+ of \d+ users|No users)$/);
}

function pageLabel(page: Page) {
  return page.getByText(/^Page \d+ of \d+$/);
}

function rowsPerPage(page: Page) {
  return page.getByRole('combobox', { name: 'Rows per page' });
}

function pagerButton(
  page: Page,
  name: 'First page' | 'Previous page' | 'Next page' | 'Last page',
) {
  return page.getByRole('button', { name });
}

function emailsOf(users: TestUser[]): string[] {
  return users.map((user) => user.email);
}

/** The rows show exactly these users, in this order. */
async function expectRows(page: Page, users: TestUser[]): Promise<void> {
  await expect(userRows(page)).toHaveCount(users.length);
  expect(await visibleEmails(page)).toEqual(emailsOf(users));
}

test.describe('the users table', () => {
  test.beforeEach(async ({ page }) => {
    await signInViaApi(page.request, ADMIN_USER);
  });

  test.describe('sorting', () => {
    test('is by name ascending by default, and clicking User reverses it and back', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      const [bravo, alpha, charlie] = await createUsers(page, testInfo, [
        { name: `Sort ${tag} Bravo` },
        { name: `Sort ${tag} Alpha` },
        { name: `Sort ${tag} Charlie` },
      ]);
      await openUsersPage(page);

      await expect(columnHeader(page, 'User')).toHaveAttribute(
        'aria-sort',
        'ascending',
      );
      for (const column of ['Role', 'Status', 'Created'] as const) {
        await expect(columnHeader(page, column)).toHaveAttribute(
          'aria-sort',
          'none',
        );
      }
      await searchUsers(page, tag);
      await expectRows(page, [alpha, bravo, charlie]);

      await sortButton(page, 'User').click();
      await expect(columnHeader(page, 'User')).toHaveAttribute(
        'aria-sort',
        'descending',
      );
      await expectRows(page, [charlie, bravo, alpha]);

      // Never unsorted: a third click goes back to ascending.
      await sortButton(page, 'User').click();
      await expect(columnHeader(page, 'User')).toHaveAttribute(
        'aria-sort',
        'ascending',
      );
      await expectRows(page, [alpha, bravo, charlie]);
    });

    test('Created sorts newest first on the first click, then oldest first', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      // Created in this order, so the names' order is not the age order.
      const [second, first, third] = await createUsers(page, testInfo, [
        { name: `Created ${tag} B` },
        { name: `Created ${tag} C` },
        { name: `Created ${tag} A` },
      ]);
      await openUsersPage(page);
      await searchUsers(page, tag);
      await expectRows(page, [third, second, first]);

      await sortButton(page, 'Created').click();
      await expect(columnHeader(page, 'Created')).toHaveAttribute(
        'aria-sort',
        'descending',
      );
      await expect(columnHeader(page, 'User')).toHaveAttribute(
        'aria-sort',
        'none',
      );
      await expectRows(page, [third, first, second]);

      await sortButton(page, 'Created').click();
      await expect(columnHeader(page, 'Created')).toHaveAttribute(
        'aria-sort',
        'ascending',
      );
      await expectRows(page, [second, first, third]);
    });

    test('Status sorts active before deactivated, and reversed on a second click', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      // The banned user's name sorts first, so name order is not status order.
      const [banned, active] = await createUsers(page, testInfo, [
        { name: `Status ${tag} A` },
        { name: `Status ${tag} B` },
      ]);
      await banUser(page.request, banned.id);
      await openUsersPage(page);
      await searchUsers(page, tag);
      await expectRows(page, [banned, active]);

      await sortButton(page, 'Status').click();
      await expect(columnHeader(page, 'Status')).toHaveAttribute(
        'aria-sort',
        'ascending',
      );
      await expectRows(page, [active, banned]);

      await sortButton(page, 'Status').click();
      await expect(columnHeader(page, 'Status')).toHaveAttribute(
        'aria-sort',
        'descending',
      );
      await expectRows(page, [banned, active]);
    });
  });

  test.describe('filters', () => {
    test('the User search matches part of a name or an email, ignoring case', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      const [byName, byEmail] = await createUsers(page, testInfo, [
        { name: `Search ${tag} Person` },
        { name: 'Search Mail Only', emailPrefix: `mail-${tag}` },
      ]);
      await openUsersPage(page);

      // By name: the tag is only in the first user's name.
      await searchUsers(page, `search ${tag.toUpperCase()}`);
      await expectRows(page, [byName]);
      await expect(summary(page)).toHaveText('Showing 1–1 of 1 users');

      // By email: the second user's name doesn't contain it. Enter applies.
      const panel = await openFilter(page, 'User');
      const searchbox = panel.getByRole('searchbox', { name: 'Name or email' });
      // The panel opens with the applied search.
      await expect(searchbox).toHaveValue(`search ${tag.toUpperCase()}`);
      await searchbox.fill(`MAIL-${tag.toUpperCase()}`);
      await searchbox.press('Enter');
      await expect(panel).toHaveCount(0);
      await expectRows(page, [byEmail]);
    });

    test('the Role filter keeps only admins or only agents', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      const [admin, agent] = await createUsers(page, testInfo, [
        { name: `Role ${tag} Admin`, role: 'admin' },
        { name: `Role ${tag} Agent` },
      ]);
      await openUsersPage(page);
      await searchUsers(page, tag);
      await expectRows(page, [admin, agent]);

      await filterBy(page, 'Role', 'Admin');
      await expectRows(page, [admin]);

      await filterBy(page, 'Role', 'Agent');
      await expectRows(page, [agent]);
    });

    test('the Status filter keeps only active or only deactivated users', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      const [active, banned] = await createUsers(page, testInfo, [
        { name: `Status ${tag} Active` },
        { name: `Status ${tag} Banned` },
      ]);
      await banUser(page.request, banned.id);
      await openUsersPage(page);
      await searchUsers(page, tag);
      await expectRows(page, [active, banned]);

      await filterBy(page, 'Status', 'Deactivated');
      await expectRows(page, [banned]);

      await filterBy(page, 'Status', 'Active');
      await expectRows(page, [active]);
    });

    test('the Created filter keeps users created within the chosen period', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      const [recent, monthOld, yearOld] = await createUsers(page, testInfo, [
        { name: `Created ${tag} A Recent` },
        { name: `Created ${tag} B Month` },
        { name: `Created ${tag} C Older` },
      ]);
      // Users can't be backdated through the API, so the real list is served
      // with two of them moved into the past: 20 and 200 days ago.
      const daysAgo = (days: number) =>
        new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
      const backdated = new Map([
        [monthOld.id, daysAgo(20)],
        [yearOld.id, daysAgo(200)],
      ]);
      await page.route('**/api/users', async (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        const response = await route.fetch();
        const body = (await response.json()) as { users: UserListItem[] };
        const users = body.users.map((user) => ({
          ...user,
          createdAt: backdated.get(user.id) ?? user.createdAt,
        }));
        await route.fulfill({ response, json: { users } });
      });
      await openUsersPage(page);
      await searchUsers(page, tag);
      await expectRows(page, [recent, monthOld, yearOld]);

      await filterBy(page, 'Created', 'Past 7 days');
      await expectRows(page, [recent]);

      await filterBy(page, 'Created', 'Past 30 days');
      await expectRows(page, [recent, monthOld]);

      await filterBy(page, 'Created', 'Past 90 days');
      await expectRows(page, [recent, monthOld]);

      await filterBy(page, 'Created', 'Past year');
      await expectRows(page, [recent, monthOld, yearOld]);
    });

    test('filters on two columns combine', async ({ page }, testInfo) => {
      const tag = uniqueTag();
      const [activeAdmin, bannedAgent, activeAgent] = await createUsers(
        page,
        testInfo,
        [
          { name: `Combo ${tag} A`, role: 'admin' },
          { name: `Combo ${tag} B` },
          { name: `Combo ${tag} C` },
        ],
      );
      await banUser(page.request, bannedAgent.id);
      await openUsersPage(page);
      await searchUsers(page, tag);
      await expectRows(page, [activeAdmin, bannedAgent, activeAgent]);

      await filterBy(page, 'Role', 'Agent');
      await expectRows(page, [bannedAgent, activeAgent]);

      await filterBy(page, 'Status', 'Active');
      await expectRows(page, [activeAgent]);
      for (const column of ['User', 'Role', 'Status'] as const) {
        await expect(filterButton(page, column)).toHaveAttribute(
          'data-active',
          'true',
        );
      }
      await expect(filterButton(page, 'Created')).toHaveAttribute(
        'data-active',
        'false',
      );
    });

    test('changes apply only on Apply: Escape and clicking outside discard them', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      const [user] = await createUsers(page, testInfo, [
        { name: `Draft ${tag} User` },
      ]);
      await openUsersPage(page);
      const unfiltered = await summary(page).innerText();
      expect(unfiltered).toMatch(/^Showing 1–\d+ of \d+ users$/);

      // Escape: nothing changes, and the draft is gone when it reopens.
      let panel = await openFilter(page, 'User');
      const searchbox = panel.getByRole('searchbox', { name: 'Name or email' });
      await searchbox.fill(tag);
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      await expect(filterButton(page, 'User')).toHaveAttribute(
        'data-active',
        'false',
      );
      await expect(summary(page)).toHaveText(unfiltered);
      panel = await openFilter(page, 'User');
      await expect(searchbox).toHaveValue('');

      // Clicking outside: the same.
      await searchbox.fill(tag);
      await page.getByRole('heading', { level: 1, name: 'Users' }).click();
      await expect(panel).toHaveCount(0);
      await expect(filterButton(page, 'User')).toHaveAttribute(
        'data-active',
        'false',
      );
      await expect(summary(page)).toHaveText(unfiltered);

      // A radio choice is a draft too.
      const rolePanel = await openFilter(page, 'Role');
      await rolePanel.getByRole('radio', { name: 'Admin' }).check();
      await page.keyboard.press('Escape');
      await expect(rolePanel).toHaveCount(0);
      await expect(filterButton(page, 'Role')).toHaveAttribute(
        'data-active',
        'false',
      );
      await expect(summary(page)).toHaveText(unfiltered);
      await openFilter(page, 'Role');
      await expect(
        rolePanel.getByRole('radio', { name: 'Admin' }),
      ).toHaveAttribute('aria-checked', 'false');
      await page.keyboard.press('Escape');
      await expect(rolePanel).toHaveCount(0);

      // Apply does filter.
      await searchUsers(page, tag);
      await expectRows(page, [user]);
    });

    test('Clear removes that column’s filter and keeps the others', async ({
      page,
    }, testInfo) => {
      const tag = uniqueTag();
      const [admin, agent] = await createUsers(page, testInfo, [
        { name: `Clear ${tag} Admin`, role: 'admin' },
        { name: `Clear ${tag} Agent` },
      ]);
      await openUsersPage(page);
      const unfiltered = await summary(page).innerText();
      await searchUsers(page, tag);
      await filterBy(page, 'Role', 'Agent');
      await expectRows(page, [agent]);

      const rolePanel = await openFilter(page, 'Role');
      await rolePanel.getByRole('button', { name: 'Clear' }).click();
      await expect(rolePanel).toHaveCount(0);
      await expect(filterButton(page, 'Role')).toHaveAttribute(
        'data-active',
        'false',
      );
      await expectRows(page, [admin, agent]);

      const userPanel = await openFilter(page, 'User');
      await userPanel.getByRole('button', { name: 'Clear' }).click();
      await expect(userPanel).toHaveCount(0);
      await expect(filterButton(page, 'User')).toHaveAttribute(
        'data-active',
        'false',
      );
      await expect(summary(page)).toHaveText(unfiltered);
      await expect(
        (await openFilter(page, 'User')).getByRole('searchbox', {
          name: 'Name or email',
        }),
      ).toHaveValue('');
    });

    test('when nothing matches, "Clear filters" removes every filter', async ({
      page,
    }) => {
      await openUsersPage(page);
      const unfiltered = await summary(page).innerText();
      // Seeded agents are active, so an agent filter alone still matches.
      await filterBy(page, 'Role', 'Agent');
      await searchUsers(page, `no-match-${uniqueTag()}`);

      const table = usersTable(page);
      await expect(
        table.getByText('No users match these filters.'),
      ).toBeVisible();
      await expect(summary(page)).toHaveText('No users');
      await expect(pageLabel(page)).toHaveText('Page 1 of 1');
      await expect(pagerButton(page, 'Next page')).toBeDisabled();

      await table.getByRole('button', { name: 'Clear filters' }).click();
      await expect(
        table.getByText('No users match these filters.'),
      ).toHaveCount(0);
      for (const column of ['User', 'Role'] as const) {
        await expect(filterButton(page, column)).toHaveAttribute(
          'data-active',
          'false',
        );
      }
      await expect(summary(page)).toHaveText(unfiltered);
    });
  });

  test.describe('pagination', () => {
    /** 12 users, named so that their name order is their index order. */
    async function createTwelve(
      page: Page,
      testInfo: Parameters<typeof createUser>[1],
    ) {
      const tag = uniqueTag();
      const users = await createUsers(
        page,
        testInfo,
        Array.from({ length: 12 }, (_, i) => ({
          name: `Page ${tag} ${String(i + 1).padStart(2, '0')}`,
        })),
      );
      return { tag, users };
    }

    test('shows 10 rows per page and pages with Next, Previous, Last and First', async ({
      page,
    }, testInfo) => {
      const { tag, users } = await createTwelve(page, testInfo);
      await openUsersPage(page);

      // The whole list: at most 10 rows on the first page, out of every user.
      const total = (await fetchUserList(page.request)).length;
      expect(total).toBeGreaterThan(10);
      await expect(rowsPerPage(page)).toHaveText('10');
      await expect(userRows(page)).toHaveCount(10);
      await expect(summary(page)).toHaveText(`Showing 1–10 of ${total} users`);

      await searchUsers(page, tag);
      await expect(summary(page)).toHaveText('Showing 1–10 of 12 users');
      await expect(pageLabel(page)).toHaveText('Page 1 of 2');
      await expectRows(page, users.slice(0, 10));
      await expect(pagerButton(page, 'First page')).toBeDisabled();
      await expect(pagerButton(page, 'Previous page')).toBeDisabled();

      await pagerButton(page, 'Next page').click();
      await expect(pageLabel(page)).toHaveText('Page 2 of 2');
      await expect(summary(page)).toHaveText('Showing 11–12 of 12 users');
      await expectRows(page, users.slice(10));
      await expect(pagerButton(page, 'Next page')).toBeDisabled();
      await expect(pagerButton(page, 'Last page')).toBeDisabled();

      await pagerButton(page, 'Previous page').click();
      await expect(pageLabel(page)).toHaveText('Page 1 of 2');
      await expectRows(page, users.slice(0, 10));

      await pagerButton(page, 'Last page').click();
      await expect(pageLabel(page)).toHaveText('Page 2 of 2');
      await expectRows(page, users.slice(10));

      await pagerButton(page, 'First page').click();
      await expect(pageLabel(page)).toHaveText('Page 1 of 2');
      await expectRows(page, users.slice(0, 10));

      // Reversed, the last page holds the first two names.
      await sortButton(page, 'User').click();
      await pagerButton(page, 'Last page').click();
      await expect(pageLabel(page)).toHaveText('Page 2 of 2');
      await expectRows(page, users.slice(0, 2).reverse());
    });

    test('changing rows per page or a filter goes back to the first page', async ({
      page,
    }, testInfo) => {
      const { tag, users } = await createTwelve(page, testInfo);
      await banUser(page.request, users[11]!.id);
      await openUsersPage(page);
      await searchUsers(page, tag);

      await pagerButton(page, 'Next page').click();
      await expect(pageLabel(page)).toHaveText('Page 2 of 2');

      await rowsPerPage(page).click();
      await page.getByRole('option', { name: '20', exact: true }).click();
      await expect(rowsPerPage(page)).toHaveText('20');
      await expect(pageLabel(page)).toHaveText('Page 1 of 1');
      await expect(summary(page)).toHaveText('Showing 1–12 of 12 users');
      await expectRows(page, users);
      await expect(pagerButton(page, 'Next page')).toBeDisabled();

      await rowsPerPage(page).click();
      await page.getByRole('option', { name: '10', exact: true }).click();
      await expect(pageLabel(page)).toHaveText('Page 1 of 2');
      await pagerButton(page, 'Next page').click();
      await expect(pageLabel(page)).toHaveText('Page 2 of 2');

      // 11 active users: still two pages, but back on the first.
      await filterBy(page, 'Status', 'Active');
      await expect(pageLabel(page)).toHaveText('Page 1 of 2');
      await expect(summary(page)).toHaveText('Showing 1–10 of 11 users');
      await expectRows(page, users.slice(0, 10));
      await expect(userRow(page, users[11]!.email)).toHaveCount(0);
      expect(
        (await fetchUserList(page.request)).find(
          (user) => user.id === users[11]!.id,
        )?.status,
      ).toBe(UserStatus.Deactivated);
    });
  });
});
