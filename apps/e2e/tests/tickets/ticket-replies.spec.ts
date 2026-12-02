// Replying to a ticket from its page, end to end: the reply form saves
// through POST /api/tickets/:id/replies, the reply joins the thread, and an
// unassigned ticket is assigned to the agent who replied.
//
// Validation, the sending state, ⌘/Ctrl+Enter and the error messages are
// covered by the web unit tests (apps/web/src/modules/tickets/test/
// {reply-form,ticket-detail}.test.tsx), and the API's rules (400 blank,
// 404 unknown ticket, 409 closed, 401 signed out) by the API e2e tests
// (apps/api/test/tickets.e2e-spec.ts).
//
// Every test opens its own ticket through the inbound email webhook, so the
// seeded tickets stay untouched.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { AGENT, signInViaApi } from '../helpers/auth.ts';
import {
  createTicket,
  fetchTicket,
  type TestTicket,
} from '../helpers/tickets.ts';

/** The requester's name createTicket gives every ticket. */
const REQUESTER = 'E2E Student';

/** Opens /tickets/:id and waits for the ticket. */
async function openTicket(page: Page, ticket: TestTicket) {
  await page.goto(`/tickets/${ticket.id}`);
  await expect(
    page.getByRole('heading', { level: 1, name: ticket.subject }),
  ).toBeVisible();
}

test.describe('replying to a ticket', () => {
  test('an agent replies to an unassigned ticket and it is stored, pending, and assigned to them', async ({
    page,
    request,
  }, testInfo) => {
    const ticket = await createTicket(request, testInfo);
    await signInViaApi(page.request, AGENT);
    await openTicket(page, ticket);

    const main = page.getByRole('main');
    const assignee = main
      .getByRole('region', { name: 'Details' })
      .getByRole('combobox', { name: 'Assignee' });
    await expect(assignee).toHaveText('Unassigned');
    await expect(
      main.getByRole('heading', { level: 2, name: 'Messages 1' }),
    ).toBeVisible();

    const text = `Thanks for writing in, we are on it. ${randomUUID()}`;
    const form = main.getByRole('form', { name: 'Reply' });
    const box = form.getByRole('textbox', { name: `Reply to ${REQUESTER}` });
    await box.fill(text);
    await form.getByRole('button', { name: 'Send reply' }).click();

    const reply = main.getByRole('article', {
      name: `Reply from ${AGENT.name}`,
    });
    await expect(reply).toContainText(text);
    await expect(reply).toContainText('Agent');
    await expect(reply.getByText('Not sent yet')).toBeVisible();
    await expect(box).toHaveValue('');
    await expect(
      main.getByRole('heading', { level: 2, name: 'Messages 2' }),
    ).toBeVisible();
    await expect(assignee).toHaveText(`${AGENT.name} (me)`);

    // Saved: the API has the reply as an agent's outbound message, not yet
    // emailed, and the ticket is assigned to the agent.
    const saved = await fetchTicket(page.request, ticket.id);
    expect(saved.assignee).toMatchObject({ name: AGENT.name });
    expect(saved.messages).toHaveLength(2);
    expect(saved.messages.at(-1)).toMatchObject({
      direction: 'outbound',
      senderType: 'agent',
      deliveryStatus: 'pending',
      textBody: text,
      author: { name: AGENT.name },
    });

    await page.reload();
    await expect(reply).toContainText(text);
    await expect(reply.getByText('Not sent yet')).toBeVisible();
  });

  test('a closed ticket shows a note instead of the reply form', async ({
    page,
    request,
  }, testInfo) => {
    const ticket = await createTicket(request, testInfo);
    await signInViaApi(page.request, AGENT);
    const closed = await page.request.patch(`/api/tickets/${ticket.id}`, {
      data: { status: 'closed' },
    });
    expect(closed.status(), 'PATCH status → closed').toBe(200);

    await openTicket(page, ticket);

    const main = page.getByRole('main');
    await expect(
      main.getByText('This ticket is closed, so it can no longer get replies.'),
    ).toBeVisible();
    await expect(main.getByRole('form', { name: 'Reply' })).toHaveCount(0);
    await expect(main.getByRole('button', { name: 'Send reply' })).toHaveCount(
      0,
    );
  });
});
