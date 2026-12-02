// The ticket detail page (/tickets/:ticketId), end to end: opening a ticket
// from a filtered list, the real ticket and thread from the API, and the way
// back to the same list. The first email (the one that describes the
// problem) shows its text from the API. Rendering states, formatting, the details card and
// the back-link logic are covered by the web unit tests
// (apps/web/src/modules/tickets/test/ticket-detail.test.tsx,
// ticket-link.test.tsx) and GET /api/tickets/:id (404, 401, thread order) by
// the API e2e tests (apps/api/test/tickets.e2e-spec.ts).
//
// The tickets come from the seed (apps/api/prisma/seed-tickets.ts); tests
// only read them, and take the expected values from the API.
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { AGENT, signInViaApi } from '../helpers/auth.ts';
import {
  expectParams,
  fetchTicket,
  fetchTickets,
  openTicketsPage,
  ticketRows,
  ticketsHeading,
} from '../helpers/tickets.ts';

test.describe('the ticket detail page', () => {
  test('an agent opens a ticket from a filtered list, reads it, and goes back to the same list', async ({
    page,
  }) => {
    await signInViaApi(page.request, AGENT);
    const list = await fetchTickets(page.request, { status: 'open' });
    const listed = list.tickets[0];
    expect(listed, 'an open ticket in the seed').toBeDefined();
    const ticket = await fetchTicket(page.request, listed!.id);
    expect(ticket.messages.length).toBeGreaterThan(0);

    await openTicketsPage(page, '?status=open');
    await ticketRows(page)
      .getByRole('link', { name: ticket.subject, exact: true })
      .click();

    await expect(page).toHaveURL(`/tickets/${ticket.id}`);
    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { level: 1, name: ticket.subject }),
    ).toBeVisible();

    const thread = main.getByRole('article');

    // The thread, oldest first, as the API returns it.
    await expect(
      main.getByRole('heading', {
        level: 2,
        name: `Messages ${ticket.messages.length}`,
      }),
    ).toBeVisible();
    await expect(thread).toHaveCount(ticket.messages.length);
    for (const [i, message] of ticket.messages.entries()) {
      const name =
        message.senderType === 'customer'
          ? `Email from ${message.fromName ?? message.fromEmail}`
          : `Reply from ${message.author?.name ?? message.fromName ?? message.fromEmail}`;
      await expect(thread.nth(i)).toHaveAccessibleName(name);
    }

    // The first email describes the problem; its text comes from the API.
    const first = ticket.messages[0]!;
    expect(first.textBody, 'the first seeded email has a text body').toEqual(
      expect.any(String),
    );
    await expect(thread.first()).toContainText(first.textBody!);

    // The back link (not the sidebar's "Tickets") returns to the filtered list.
    await main.getByRole('link', { name: 'Tickets', exact: true }).click();

    await expect(ticketsHeading(page)).toBeVisible();
    await expectParams(page, { status: 'open' });
    await expect(
      ticketRows(page).getByRole('link', { name: ticket.subject, exact: true }),
    ).toBeVisible();
  });

  test('an unknown ticket id shows "Ticket not found."', async ({ page }) => {
    await signInViaApi(page.request, AGENT);

    await page.goto(`/tickets/${randomUUID()}`);

    await expect(page.getByText('Ticket not found.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
  });
});
