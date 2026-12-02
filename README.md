# Helpdesk

AI-powered ticket management system. See [project-scope.md](project-scope.md), [tech-stack.md](tech-stack.md), and [implementation-plan.md](implementation-plan.md).

## Screenshots

The web app follows Apple's design language with Liquid Glass, in light and dark mode. The screenshots use the dev seed data (`pnpm db:seed`).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-dark.jpg">
  <img alt="The dashboard: open tickets, new tickets, unassigned queue, first response and resolution times, ticket volume over 30 days, and the tickets that need attention" src="docs/screenshots/dashboard-light.jpg">
</picture>

| Tickets: cards (dark)                                                                                                        | Tickets: table (light)                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| ![The ticket list as cards in dark mode, with status, priority and category badges](docs/screenshots/tickets-cards-dark.jpg) | ![The ticket list as a table in light mode, with sorting and a filter on every column](docs/screenshots/tickets-table-light.jpg) |

| Sign in (dark)                                                                                         | Sign in (light)                                                                                          |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| ![The sign-in page in dark mode: a glass panel over a dark wallpaper](docs/screenshots/login-dark.jpg) | ![The sign-in page in light mode: a glass panel over a soft wallpaper](docs/screenshots/login-light.jpg) |

To refresh them, sign in as a dev agent with the seed data and capture the pages at 1600 × 1000 (2x).

## Structure

```
apps/
  api/        NestJS 12 backend (ESM, Vitest) — http://localhost:3000/api
  web/        React 19 + Vite 8 + Tailwind 4 + shadcn/ui — http://localhost:5173
  e2e/        Playwright end-to-end tests (run against both apps)
packages/
  shared/     Zod schemas and types shared by api and web
```

## Requirements

- Node.js 24 (see `.nvmrc`; 24.15+ recommended for the NestJS CLI generators)
- pnpm 11 (`corepack enable` picks up the version from `package.json`)
- Docker (for local Postgres)

## Getting started

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm db:up        # start Postgres in Docker (host port 5433)
pnpm db:migrate   # apply migrations
pnpm db:seed      # create the dev users (see below)
pnpm dev          # start shared (watch), api, and web
```

Open http://localhost:5173. The web dev server proxies `/api/*` to the API, so the browser sees a single origin.

## Dev users

`pnpm db:seed` creates these users. The API e2e tests also seed them before they run. Sign-up is disabled, so these are the only accounts.

| Name           | Email                     | Role  | Password (from `apps/api/.env`)                           |
| -------------- | ------------------------- | ----- | --------------------------------------------------------- |
| Helpdesk Admin | admin@example.com         | admin | `ADMIN_PASSWORD`, default **`password123`**               |
| Maya Thompson  | maya.thompson@example.com | agent | `SEED_USER_PASSWORD`, default **`helpdesk-dev-password`** |
| Daniel Okafor  | daniel.okafor@example.com | agent | same                                                      |
| Sofia Ramirez  | sofia.ramirez@example.com | agent | same                                                      |
| Liam Chen      | liam.chen@example.com     | agent | same                                                      |
| Priya Nair     | priya.nair@example.com    | agent | same                                                      |

- **The admin** (`ADMIN_EMAIL` / `ADMIN_PASSWORD`) is always ensured: the seed creates it if it is missing, or gives the existing user the admin role. In production, run the seed with your own admin values.
- **The agents** are seeded only when `SEED_USER_PASSWORD` is set. Leave it unset in production.
- **Sample tickets** are seeded with the agents: 24 support emails for a fictional online school (`apps/api/prisma/seed-tickets.ts`), with open, resolved and closed tickets in every category (a few unclassified), threads with agent replies and attachment metadata. Student addresses use reserved `example.com/.org/.net` domains, so nothing sent from them reaches a real inbox. Re-seeding adds only missing tickets and leaves existing ones as they are.
- **Ticket history** for the dashboard: about 180 more tickets spread over the past 90 days (`apps/api/prisma/seed-ticket-history.ts`), generated from a fixed random seed with realistic weekday and working-hour patterns, reply and resolution times by priority, and replies from the dev agents. Each run produces the same tickets (dated relative to the seed run).
- **Production is checked at startup** (`apps/api/src/config/env.ts`): with `NODE_ENV=production` the API and the seed refuse to run if `SEED_USER_PASSWORD` is set, if `ADMIN_EMAIL` is an `@example.com` address, if `ADMIN_PASSWORD` is a published default or shorter than 16 characters, if neither `CLIENT_IP_HEADER` nor `TRUSTED_PROXIES` is set, if the inbound email webhook credentials (`INBOUND_EMAIL_WEBHOOK_USER`, and `INBOUND_EMAIL_WEBHOOK_PASSWORD` of 24+ characters) are missing, or if `SUPPORT_EMAIL` (the address replies come from) is missing or an `@example.com` address. An `https` `BETTER_AUTH_URL` requires `NODE_ENV=production`.
- **Existing users keep their password:** seeding never resets it. To change it, update the variable, delete the user, and seed again.

## Inbound email

Email sent to the support address becomes a ticket. Postmark receives it and POSTs it to `POST /api/webhooks/email/inbound`:

- **Credentials:** Postmark has no webhook signatures, so the webhook requires HTTP Basic auth with `INBOUND_EMAIL_WEBHOOK_USER` / `INBOUND_EMAIL_WEBHOOK_PASSWORD`. Set the inbound webhook URL in Postmark to `https://<user>:<password>@<api host>/api/webhooks/email/inbound`. While the variables are unset, the webhook rejects every request.
- **What happens to an email:** a new email opens an `open` ticket. A reply (its `In-Reply-To` / `References` name a stored message) from the ticket's requester is added to that ticket and reopens it if it was `resolved`. A reply to a `closed` ticket, or from another sender, opens a new ticket. Auto-replies, bounces and bulk mail are ignored. A redelivered email (same `Message-ID`) is stored once, so Postmark's retries are safe.
- **Attachments** are stored as metadata only (name, type, size). The webhook accepts bodies up to 50 MB; other routes keep the 100 KB default.
- **Try it locally:** with the dev values from `.env.example`:

  ```bash
  curl -u postmark:local-inbound-webhook-password -H 'Content-Type: application/json' \
    -d '{"MessageID":"local-1","FromFull":{"Email":"student@example.com","Name":"Student"},"Subject":"Cannot log in","TextBody":"Help!","Headers":[]}' \
    http://localhost:3000/api/webhooks/email/inbound
  ```

## Replies

Agents answer a ticket from its page (`POST /api/tickets/:id/replies`):

- **Threading:** a reply is stored as an outbound message (`senderType: agent`; the student's emails are `customer`) from `SUPPORT_EMAIL` / `SUPPORT_NAME`, with its own `Message-ID` (on the support address's domain) and `In-Reply-To` / `References` pointing at the thread's latest message. When the student answers, their email lands back in the same ticket.
- **Not sent yet:** sending email is not built yet (plan 4.9). Replies are saved as `pending`, and the ticket page marks them "Not sent yet", so nobody mistakes them for delivered.
- **Rules:** a closed ticket can't get replies (409). Replying to an unassigned ticket assigns it to the agent who replied.

## Scripts

All scripts run across the workspace through Turborepo:

| Command             | What it does                          |
| ------------------- | ------------------------------------- |
| `pnpm dev`          | Run all apps in watch mode            |
| `pnpm build`        | Build all packages                    |
| `pnpm lint`         | Lint with oxlint                      |
| `pnpm typecheck`    | Type-check all packages               |
| `pnpm test`         | Run unit tests (Vitest)               |
| `pnpm e2e`          | Run the Playwright tests (see below)  |
| `pnpm format`       | Format with Prettier                  |
| `pnpm db:up / down` | Start / stop Postgres                 |
| `pnpm db:migrate`   | Create and apply a migration (Prisma) |
| `pnpm db:generate`  | Regenerate the Prisma client          |
| `pnpm db:seed`      | Create the dev users (idempotent)     |
| `pnpm db:studio`    | Open Prisma Studio                    |

Run a script in one package with `--filter`, e.g. `pnpm --filter @helpdesk/api test:e2e`.

## End-to-end tests (Playwright)

`apps/e2e` holds the Playwright tests (`apps/e2e/tests/*.spec.ts`). They run against production builds of the API and the web app, on their own ports and their own database, so they can run while `pnpm dev` is up and never touch your dev data.

```bash
pnpm db:up                                       # Postgres must be running
pnpm --filter @helpdesk/e2e install-browsers     # once: downloads Chromium
pnpm e2e                                         # builds both apps, then runs the tests
pnpm --filter @helpdesk/e2e e2e:ui               # Playwright UI mode (build first with pnpm build)
pnpm --filter @helpdesk/e2e e2e:report           # open the last HTML report
```

Each run:

1. Creates the `helpdesk_test` database in the docker-compose Postgres if it is missing, applies the migrations, empties every table, and seeds the admin and dev agents (`apps/e2e/scripts/prepare-db.ts`). It refuses any database whose name doesn't end in `_test`.
2. Starts the API on http://localhost:3001 (`NODE_ENV=test`, with a fresh random `BETTER_AUTH_SECRET`; sign-in rate limiting is on in production only). It does not read `apps/api/.env`.
3. Serves the built web app with `vite preview` on http://localhost:5174, proxying `/api` to that API.

Test settings and the seeded credentials are in `apps/e2e/env.ts`. Override them with `E2E_DATABASE_URL`, `E2E_API_PORT`, `E2E_WEB_PORT`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` and `E2E_SEED_USER_PASSWORD`.

## Notes

- **TypeScript is pinned to 6.0.x** (in the `catalog` in `pnpm-workspace.yaml`). TypeScript 7 has no JS API yet, which the NestJS CLI requires.
- **Shared dependency versions** live in the pnpm `catalog`. Reference them with `"catalog:"` in a `package.json`.
- **Dependency install scripts are blocked** by pnpm 11 unless listed under `allowBuilds` in `pnpm-workspace.yaml` (currently only Prisma's).
- **Prisma 7:** the schema is in `apps/api/prisma/`, the config (database URL) in `apps/api/prisma7.config.ts`, and the client is generated into `apps/api/src/generated/prisma/` (gitignored, regenerated automatically by Turbo).
- **Postgres runs on host port 5433** to avoid clashing with other local Postgres instances on 5432.
- **`@helpdesk/shared` is a compiled package.** Its `dist/` is built before the apps start; `pnpm dev` keeps it rebuilding in watch mode.
- **shadcn/ui components** are added from `apps/web`: `pnpm dlx shadcn@latest add <component>`.
