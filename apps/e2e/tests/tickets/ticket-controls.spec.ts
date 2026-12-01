// The ticket detail page's controls (the Details card's Status, Category and
// Assignee), end to end: each change saves through PATCH /api/tickets/:id and
// is still there after a reload and in the API.
//
// Option lists, the allowed status moves, the optimistic display and error
// messages are covered by the web unit tests
// (apps/web/src/modules/tickets/test/{status-select,category-select,
// assignee-picker}.test.tsx) and the API's rules (409 for a disallowed move,
// 400 for an unassignable user, 401 signed out) by the API e2e tests
// (apps/api/test/tickets.e2e-spec.ts).
//
// Closing is final, so every test opens its own ticket through the inbound
// email webhook instead of changing the seeded ones.
import { expect, test, type Page } from '@playwright/test';
import { AGENT, signInViaApi } from '../helpers/auth.ts';
import { createTicket, fetchTicket } from '../helpers/tickets.ts';

/** The Details card on /tickets/:id. */
function detailsCard(page: Page) {
  return page.getByRole('region', { name: 'Details' });
}

/** Opens /tickets/:id and waits for the ticket. */
async function openTicket(page: Page, ticket: { id: string; subject: string }) {
  await page.goto(`/tickets/${ticket.id}`);
  await expect(
    page.getByRole('heading', { level: 1, name: ticket.subject }),
  ).toBeVisible();
}

/** Picks `option` in one of the Details card's selects and waits for the save. */
async function choose(page: Page, select: string, option: string) {
  const combobox = detailsCard(page).getByRole('combobox', { name: select });
  await combobox.click();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      new URL(response.url()).pathname.startsWith('/api/tickets/'),
  );
  await page.getByRole('option', { name: option, exact: true }).click();
  expect((await saved).status(), `PATCH ${select} → ${option}`).toBe(200);
  await expect(combobox).toHaveText(option);
}

test.describe('the ticket controls', () => {
  test('an agent assigns a ticket to themself, classifies it, resolves it and closes it', async ({
    page,
    request,
  }, testInfo) => {
    const ticket = await createTicket(request, testInfo);
    await signInViaApi(page.request, AGENT);
    await openTicket(page, ticket);

    const details = detailsCard(page);
    const status = details.getByRole('combobox', { name: 'Status' });
    const category = details.getByRole('combobox', { name: 'Category' });
    const assignee = details.getByRole('combobox', { name: 'Assignee' });
    const assignToMe = details.getByRole('button', { name: 'Assign to me' });

    await expect(status).toHaveText('Open');
    await expect(category).toHaveText('Unclassified');
    await expect(assignee).toHaveText('Unassigned');

    await assignToMe.click();
    await expect(assignee).toHaveText(`${AGENT.name} (me)`);
    await expect(assignToMe).toHaveCount(0);

    await choose(page, 'Category', 'Technical question');
    await choose(page, 'Status', 'Resolved');
    await choose(page, 'Status', 'Closed');

    await expect(status).toBeDisabled();
    await expect(details.getByText('Closed tickets are final.')).toBeVisible();

    // Saved: the API and a fresh page agree.
    const saved = await fetchTicket(page.request, ticket.id);
    expect(saved).toMatchObject({
      status: 'closed',
      category: 'technical_question',
      assignee: { name: AGENT.name },
    });
    expect(saved.resolvedAt).not.toBeNull();
    expect(saved.closedAt).not.toBeNull();

    await page.reload();
    await expect(status).toHaveText('Closed');
    await expect(status).toBeDisabled();
    await expect(category).toHaveText('Technical question');
    await expect(assignee).toHaveText(`${AGENT.name} (me)`);
    await expect(assignToMe).toHaveCount(0);
  });

  test('an open ticket can be closed directly', async ({
    page,
    request,
  }, testInfo) => {
    const ticket = await createTicket(request, testInfo);
    await signInViaApi(page.request, AGENT);
    await openTicket(page, ticket);

    await choose(page, 'Status', 'Closed');

    const status = detailsCard(page).getByRole('combobox', { name: 'Status' });
    await expect(status).toBeDisabled();
    expect((await fetchTicket(page.request, ticket.id)).status).toBe('closed');
  });
});
