// Smoke test for the e2e setup: the web app is served, it reaches the API
// through the /api proxy, and the seeded admin can sign in on the test
// database and see the dashboard's data.
import { expect, test } from '@playwright/test';
import { ADMIN } from '../env.ts';
import { ADMIN_USER, expectHomeOf } from './helpers/auth.ts';

test('the API is reachable through the web server', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({ status: 'ok' });
});

test('the seeded admin signs in and sees the dashboard', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expectHomeOf(page, ADMIN_USER.name);

  // The dashboard loads real figures from the API (GET /api/dashboard/stats).
  const keyFigures = page.getByRole('region', { name: 'Key figures' });
  await expect(
    keyFigures.getByRole('link', { name: /^Open tickets/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Ticket volume' }),
  ).toBeVisible();
});
