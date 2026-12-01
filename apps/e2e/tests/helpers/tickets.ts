// Helpers for the ticket list (/tickets, GET /api/tickets).
//
// The list is paged, sorted and filtered by the API, and its state lives in
// the URL query string. The seed (apps/api/prisma/seed-tickets.ts, run by
// scripts/prepare-db.ts) creates the tickets. Tests read the expected rows
// and totals back from the API with the same query, so they keep working if
// other tests add tickets later.
import { randomUUID } from 'node:crypto';
import {
  InboundEmailOutcome,
  inboundEmailResponseSchema,
  ticketDetailSchema,
  ticketListResponseSchema,
  type TicketDetail,
  type TicketListQueryInput,
  type TicketListResponse,
} from '@helpdesk/shared';
import {
  expect,
  type APIRequestContext,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { INBOUND_WEBHOOK } from '../../env.ts';

/** The columns of the tickets table, by their header label. */
export type TicketColumn =
  'Ticket' | 'Status' | 'Priority' | 'Category' | 'Assignee' | 'Created';

/** Query params as the URL holds them (strings). */
export type TicketParams = Record<string, string>;

/** `GET /api/tickets` with `params`, as the signed-in user, parsed. */
export async function fetchTickets(
  request: APIRequestContext,
  params: TicketListQueryInput = {},
): Promise<TicketListResponse> {
  const response = await request.get('/api/tickets', {
    params: params as Record<string, string | number>,
  });
  expect(response.status(), 'GET /api/tickets').toBe(200);
  return ticketListResponseSchema.parse(await response.json());
}

/** `GET /api/tickets/:id` as the signed-in user, parsed. */
export async function fetchTicket(
  request: APIRequestContext,
  id: string,
): Promise<TicketDetail> {
  const response = await request.get(`/api/tickets/${encodeURIComponent(id)}`);
  expect(response.status(), `GET /api/tickets/${id}`).toBe(200);
  return ticketDetailSchema.parse(await response.json());
}

/** The subjects of a page from `fetchTickets`, in order. */
export function subjectsOf({ tickets }: TicketListResponse): string[] {
  return tickets.map((ticket) => ticket.subject);
}

/** "Page 1 of 3" for `total` tickets at 10 per page. */
export function pageLabel(page: number, total: number, pageSize = 10): string {
  return `Page ${page} of ${Math.max(Math.ceil(total / pageSize), 1)}`;
}

/** "Showing 1–10 of 24 tickets" for page `page` of `total` tickets. */
export function showingLabel(
  page: number,
  total: number,
  pageSize = 10,
): string {
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return `Showing ${first}–${last} of ${total} tickets`;
}

export function ticketsHeading(page: Page) {
  return page.getByRole('heading', { level: 1, name: 'Tickets' });
}

/** The table view's table (the loading skeleton is hidden from it). */
export function ticketsTable(page: Page) {
  return page.getByRole('table');
}

/** The table's body rows (the header row has no cells). */
export function ticketRows(page: Page) {
  return ticketsTable(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell') });
}

/** The card view's cards (each named with its subject). */
export function ticketCards(page: Page) {
  return page.getByRole('list', { name: 'tickets' }).getByRole('article');
}

/** The toggle buttons in the page header. */
export function viewButton(page: Page, view: 'Table view' | 'Card view') {
  return page
    .getByRole('group', { name: 'View' })
    .getByRole('button', { name: view });
}

/** The pagination footer's text, e.g. "Showing 1–10 of 24 tickets". */
export function footerText(page: Page, text: string | RegExp) {
  return page.getByText(text, { exact: true });
}

/**
 * Checks that the visible tickets (rows or cards) are exactly `subjects`, in
 * this order.
 */
export async function expectSubjects(
  page: Page,
  subjects: string[],
  view: 'table' | 'cards' = 'table',
): Promise<void> {
  if (view === 'table') {
    await expect(ticketRows(page)).toHaveCount(subjects.length);
    await expect(ticketRows(page)).toContainText(subjects);
  } else {
    const cards = ticketCards(page);
    await expect(cards).toHaveCount(subjects.length);
    for (const [i, subject] of subjects.entries()) {
      await expect(cards.nth(i)).toHaveAccessibleName(subject);
    }
  }
}

/**
 * Checks that the page is /tickets with exactly these query params (the list
 * leaves defaults out of the URL).
 */
export async function expectParams(
  page: Page,
  expected: TicketParams,
): Promise<void> {
  await expect(page).toHaveURL((url) => {
    if (url.pathname !== '/tickets') return false;
    const actual = Object.fromEntries(url.searchParams);
    const keys = Object.keys(expected);
    return (
      Object.keys(actual).length === keys.length &&
      keys.every((key) => actual[key] === expected[key])
    );
  });
}

/** Opens /tickets (with an optional query string) and waits for the list. */
export async function openTicketsPage(page: Page, query = ''): Promise<void> {
  await page.goto(`/tickets${query}`);
  await expect(ticketsHeading(page)).toBeVisible();
  await expect(
    page.getByText(/^(Showing \d+–\d+ of \d+|No) tickets$/),
  ).toBeVisible();
}

/**
 * The button that opens a column's filter: the funnel in the table header,
 * or the toolbar button in card view (and for hidden columns on small
 * screens). Only the visible one matches.
 */
export function filterButton(page: Page, column: TicketColumn) {
  return page.getByRole('button', { name: `Filter by ${column}` });
}

/** The popover a filter button opens. */
export function filterPanel(page: Page, column: TicketColumn) {
  return page.getByRole('dialog', { name: `Filter by ${column}` });
}

/** Picks `option` in a column's radio filter and applies it. */
export async function filterBy(
  page: Page,
  column: Exclude<TicketColumn, 'Ticket'>,
  option: string,
): Promise<void> {
  await filterButton(page, column).click();
  const panel = filterPanel(page, column);
  await panel.getByRole('radio', { name: option, exact: true }).check();
  await panel.getByRole('button', { name: 'Apply' }).click();
  await expect(panel).toHaveCount(0);
  await expect(filterButton(page, column)).toHaveAttribute(
    'data-active',
    'true',
  );
}

/** A ticket a test opened for itself (see `createTicket`). */
export type TestTicket = { id: string; subject: string };

/**
 * Opens a new ticket the way a student's email does: a Postmark-style payload
 * to the inbound email webhook (no outside service involved). The ticket is
 * open, unassigned and unclassified, and its subject is unique, so tests can
 * change it (even close it) without touching the seeded tickets.
 */
export async function createTicket(
  request: APIRequestContext,
  testInfo: TestInfo,
  subjectPrefix = 'E2E ticket',
): Promise<TestTicket> {
  const id = randomUUID();
  const subject = `${subjectPrefix} ${id.slice(0, 8)}-${testInfo.retry}`;
  const credentials = Buffer.from(
    `${INBOUND_WEBHOOK.username}:${INBOUND_WEBHOOK.password}`,
  ).toString('base64');
  const response = await request.post('/api/webhooks/email/inbound', {
    headers: { Authorization: `Basic ${credentials}` },
    data: {
      MessageID: id,
      FromFull: { Email: `student-${id}@uni.example`, Name: 'E2E Student' },
      Subject: subject,
      TextBody: 'Hello, I need some help with my account.',
      Headers: [{ Name: 'Message-ID', Value: `<${id}@uni.example>` }],
      Attachments: [],
    },
  });
  expect(response.status(), 'POST /api/webhooks/email/inbound').toBe(200);
  const body = inboundEmailResponseSchema.parse(await response.json());
  expect(body.outcome).toBe(InboundEmailOutcome.Created);
  return { id: body.ticketId!, subject };
}
