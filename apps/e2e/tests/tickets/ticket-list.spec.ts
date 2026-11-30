// The ticket list (/tickets), end to end: what only the real browser, API and
// database prove together. Sorting, each filter option, URL mapping, paging,
// the empty/error states and the card/table switch are covered by the web
// unit tests (apps/web/src/modules/tickets/test/, server-data-table.test.tsx,
// tickets.page.test.tsx) and the API e2e tests (apps/api/test/tickets.e2e-spec.ts).
//
// The tickets come from the seed (apps/api/prisma/seed-tickets.ts). Tests
// don't change them, and compare the page with what GET /api/tickets returns
// for the same query instead of hardcoding totals, so tickets added by other
// tests can't break them.
import { expect, test } from '@playwright/test';
import {
  ADMIN_USER,
  AGENT,
  loginHeading,
  signInViaApi,
  submitLoginForm,
} from '../helpers/auth.ts';
import {
  expectParams,
  expectSubjects,
  fetchTickets,
  filterBy,
  filterButton,
  footerText,
  openTicketsPage,
  pageLabel,
  showingLabel,
  subjectsOf,
  ticketsHeading,
  ticketsTable,
  viewButton,
} from '../helpers/tickets.ts';

test.describe('the ticket list', () => {
  test('an agent opens Tickets from the sidebar and sees the newest tickets, paged', async ({
    page,
  }) => {
    await signInViaApi(page.request, AGENT);
    const expected = await fetchTickets(page.request);
    // The seed has more than one page of tickets, newest first.
    expect(expected.total).toBeGreaterThan(10);
    const created = expected.tickets.map((t) => Date.parse(t.createdAt));
    expect(created).toEqual(created.toSorted((a, b) => b - a));

    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Tickets' })
      .click();

    await expect(page).toHaveURL(/\/tickets$/);
    await expect(ticketsHeading(page)).toBeVisible();
    await expectSubjects(page, subjectsOf(expected));
    await expect(
      footerText(page, showingLabel(1, expected.total)),
    ).toBeVisible();
    await expect(footerText(page, pageLabel(1, expected.total))).toBeVisible();
  });

  test('a filter is applied by the API, kept in the URL, and survives a reload', async ({
    page,
  }) => {
    await signInViaApi(page.request, AGENT);
    const open = await fetchTickets(page.request, { status: 'open' });
    const all = await fetchTickets(page.request);
    // The filter must actually narrow the list.
    expect(open.total).toBeGreaterThan(0);
    expect(open.total).toBeLessThan(all.total);
    await openTicketsPage(page);

    await filterBy(page, 'Status', 'Open');

    await expectParams(page, { status: 'open' });
    await expectSubjects(page, subjectsOf(open));
    await expect(footerText(page, showingLabel(1, open.total))).toBeVisible();

    await page.reload();

    await expectParams(page, { status: 'open' });
    await expectSubjects(page, subjectsOf(open));
    await expect(footerText(page, showingLabel(1, open.total))).toBeVisible();
    await expect(filterButton(page, 'Status')).toHaveAttribute(
      'data-active',
      'true',
    );
  });

  test('the card view choice is remembered after a reload', async ({
    page,
  }) => {
    await signInViaApi(page.request, AGENT);
    const expected = await fetchTickets(page.request);
    await openTicketsPage(page);

    await viewButton(page, 'Card view').click();

    await expect(viewButton(page, 'Card view')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(ticketsTable(page)).toHaveCount(0);
    await expectSubjects(page, subjectsOf(expected), 'cards');

    await page.reload();

    await expect(ticketsHeading(page)).toBeVisible();
    await expect(viewButton(page, 'Card view')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(ticketsTable(page)).toHaveCount(0);
    await expectSubjects(page, subjectsOf(expected), 'cards');
  });
});

test.describe('access to the ticket list', () => {
  test('signed out, /tickets goes to /login and back after signing in', async ({
    page,
  }) => {
    await page.goto('/tickets?status=open');

    await expect(page).toHaveURL(/\/login$/);
    await expect(loginHeading(page)).toBeVisible();

    await submitLoginForm(page, AGENT);

    await expect(ticketsHeading(page)).toBeVisible();
    await expectParams(page, { status: 'open' });
  });

  test('an admin opens Tickets from the sidebar too', async ({ page }) => {
    await signInViaApi(page.request, ADMIN_USER);
    const expected = await fetchTickets(page.request);
    await page.goto('/');

    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Tickets' })
      .click();

    await expect(page).toHaveURL(/\/tickets$/);
    await expect(ticketsHeading(page)).toBeVisible();
    await expectSubjects(page, subjectsOf(expected));
  });
});
