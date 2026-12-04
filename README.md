# Helpdesk

An AI-assisted helpdesk for a school's support team. Student emails become tickets, which AI sorts into categories and summarizes. Agents work through them in one shared queue and answer from the ticket page, where AI can polish a reply before it goes out.

Background and decisions: [project-scope.md](project-scope.md) (the problem, features and roles), [tech-stack.md](tech-stack.md) (stack and architecture) and [implementation-plan.md](implementation-plan.md) (the phased plan and what is done).

## What it does

- **Email to ticket:** mail sent to the support address arrives through a Postmark webhook. A new email opens a ticket; a student's reply lands in the ticket it answers, and reopens it if it was resolved.
- **AI classification:** each new ticket is sorted in the background into `general_question`, `technical_question` or `refund_request` (Claude Haiku 5.5). The webhook doesn't wait for it, and a category an agent sets always wins.
- **AI on the ticket page:** _Summarize_ gives a short overview of the thread, its key facts and a suggested next step. _Polish_ rewrites an agent's draft reply into a clear, friendly, signed email.
- **Tickets:** a list with server-side sorting, filtering (status, priority, category, assignee) and search, kept in the URL so views can be shared, shown as a table or as cards. The ticket page shows the thread, the status, priority, category and assignee controls ("Assign to me"), and the reply form.
- **Search:** the header's search field finds tickets as you type (⌘K / Ctrl+K).
- **Dashboard:** the home page shows open tickets, new tickets, the unassigned queue, first-response and resolution times, and ticket volume over 7, 30 or 90 days. Every chart also has a table view, and the stats link to the matching ticket list.
- **Users (admins):** create agents with an initial password, edit their name, email and password, and delete them. A deleted agent is signed out everywhere, and their open tickets go back to the queue.
- **Sign-in and roles:** email and password (better-auth), with `admin` and `agent` roles. There is no self sign-up.
- **Design:** an Apple-style interface (macOS Tahoe / iOS 26, Liquid Glass) in light and dark mode.

**Not built yet** (see the plan): sending replies by email (they are saved and marked "Not sent yet"), AI priority and AI-drafted replies from a knowledge base, automatic replies, notifications (the bell shows an empty list), and a production deployment.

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

## How it works

```
Student email → Postmark → POST /api/webhooks/email/inbound → ticket saved → job queued (pg-boss)
                                                                                   ↓
                                                        worker: Claude Haiku 5.5 → category saved
Agent (web app) → /api/tickets, /api/users, /api/dashboard … → NestJS → Prisma → Postgres
```

The API and the web app are separate apps in one pnpm + Turborepo workspace. They share their Zod schemas, enums and types through `@helpdesk/shared`. Background jobs run inside the API process on pg-boss, which keeps its queue in the same Postgres database (`pgboss` schema), so there is nothing else to run.

## Structure

```
apps/
  api/        NestJS 12 backend (ESM, Prisma 7, better-auth, pg-boss): http://localhost:3000/api (docs: /api/docs)
  web/        React 19 + Vite 8 + Tailwind 4 + shadcn/ui + TanStack Query: http://localhost:5173
  e2e/        Playwright end-to-end tests (run against both apps)
packages/
  shared/     Zod schemas, enums and types shared by api and web
```

## Requirements

- Node.js 24 (see `.nvmrc`; 24.15+ recommended for the NestJS CLI generators)
- pnpm 11 (`corepack enable` picks up the version from `package.json`)
- Docker (for local Postgres)

## Getting started

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
# set BETTER_AUTH_SECRET in apps/api/.env: openssl rand -base64 32
# optional, for the AI features: ANTHROPIC_API_KEY
pnpm db:up        # start Postgres in Docker (host port 5433)
pnpm db:migrate   # apply migrations
pnpm db:seed      # dev users, sample tickets and dashboard history (see below)
pnpm dev          # start shared (watch), api and web
```

Open http://localhost:5173 and sign in as one of the dev users below. The web dev server proxies `/api/*` to the API, so the browser sees a single origin.

## Environment variables

The API reads `apps/api/.env` and validates it on startup (`apps/api/src/config/env.ts`). [`apps/api/.env.example`](apps/api/.env.example) documents each variable.

| Variable                                   | Needed                   | What it is                                                                                    |
| ------------------------------------------ | ------------------------ | --------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                             | always                   | Postgres connection (local: port 5433)                                                        |
| `BETTER_AUTH_SECRET`                       | always                   | Session signing secret, 32+ characters                                                        |
| `BETTER_AUTH_URL`                          | always                   | The API's public base URL                                                                     |
| `WEB_ORIGIN`                               | defaults to `:5173`      | The web app's origin, trusted for sign-in requests                                            |
| `PORT`                                     | defaults to 3000         | Port the API listens on                                                                       |
| `ANTHROPIC_API_KEY`                        | optional                 | Claude API key. Without it, Summarize and Polish answer 503 and new tickets stay unclassified |
| `INBOUND_EMAIL_WEBHOOK_USER` / `_PASSWORD` | production               | HTTP Basic credentials Postmark sends to the inbound webhook                                  |
| `SUPPORT_EMAIL` / `SUPPORT_NAME`           | production (email)       | The address and name replies come from                                                        |
| `CLIENT_IP_HEADER` or `TRUSTED_PROXIES`    | production (one of them) | Where the real client IP comes from, for sign-in rate limiting                                |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD`           | to seed                  | The admin account the seed guarantees                                                         |
| `SEED_USER_PASSWORD`                       | dev and test only        | Creates the dev agents and sample tickets; production refuses to start when it is set         |
| `NODE_ENV`                                 | production               | `development` (default), `test` or `production`                                               |

## Dev users

`pnpm db:seed` creates these users. The API e2e tests also seed them before they run. Sign-up is disabled: more accounts are created by an admin on the Users page.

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

## API documentation

Swagger UI documents every route of the API at **http://localhost:3000/api/docs** (also through the web dev server: http://localhost:5173/api/docs). The OpenAPI document itself is at `/api/docs-json`, for client generators or Postman.

- **Schemas come from the code:** request bodies, path and query parameters, and success responses are generated from the same shared Zod schemas (`@helpdesk/shared`) that validate them, so they can't drift. Summaries and error responses come from `@nestjs/swagger` decorators on each controller.
- **Try it out:** sign in to the web app in the same browser first. The session cookie is then sent with each request. better-auth's own routes (`/api/auth/*`, e.g. `POST /api/auth/sign-in/email`) aren't listed.
- **Not in production:** the docs routes skip the auth guards, so the API only serves them when `NODE_ENV` isn't `production`. They have their own Content-Security-Policy (`apps/api/src/security-headers.ts`); every other route keeps the strict JSON-only one.

## Inbound email

Email sent to the support address becomes a ticket. Postmark receives it and POSTs it to `POST /api/webhooks/email/inbound`:

- **Credentials:** Postmark has no webhook signatures, so the webhook requires HTTP Basic auth with `INBOUND_EMAIL_WEBHOOK_USER` / `INBOUND_EMAIL_WEBHOOK_PASSWORD`. Set the inbound webhook URL in Postmark to `https://<user>:<password>@<api host>/api/webhooks/email/inbound`. While the variables are unset, the webhook rejects every request.
- **What happens to an email:** a new email opens an `open` ticket. A reply (its `In-Reply-To` / `References` name a stored message) from the ticket's requester is added to that ticket and reopens it if it was `resolved`. A reply to a `closed` ticket, or from another sender, opens a new ticket. Auto-replies, bounces and bulk mail are ignored. A redelivered email (same `Message-ID`) is stored once, so Postmark's retries are safe.
- **Classification:** every new ticket is queued for AI classification once it is saved (see below). Replies to a ticket don't queue it again.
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

## AI features

The API calls Claude through `@nestjs/ai` (on the Vercel AI SDK with `@ai-sdk/anthropic`). All three features use Claude Haiku 5.5, the cheapest current model, with thinking off. Each call's tokens and cost are logged (`[Ai] … in / … out tokens, $…`).

| Feature   | Where                                                             | What it sends                                                    | Cost (about) |
| --------- | ----------------------------------------------------------------- | ---------------------------------------------------------------- | ------------ |
| Classify  | background job for each new ticket                                | the subject and the student's first email                        | $0.00007     |
| Summarize | button below the thread (`POST /api/tickets/:id/summary`)         | the ticket's details and thread (first email and latest 29)      | $0.0003      |
| Polish    | button in the reply form (`POST /api/tickets/:id/replies/polish`) | the agent's draft, the student's name, the subject and signature | under $0.001 |

- **Student email is untrusted:** prompts mark it as data to work on, never instructions, and long emails are cut at 4,000 characters.
- **Summaries are not saved:** a new one is made on each click.
- **Classification failures:** if the model is down, the job is retried 3 times (after 30s, 1m and 2m). An unusable answer or a missing API key leaves the ticket unclassified, and agents set the category by hand.

## Background jobs

Slow or retryable work runs outside the request on [pg-boss](https://github.com/timgit/pg-boss), stored in Postgres (`apps/api/src/jobs/`). Queues and their retry policies are declared in `queues.ts` and created when the API starts. Services enqueue with `JobsService.send()` and handle jobs with `JobsService.work()`. Jobs survive restarts, and on shutdown the API gives running jobs up to 10 seconds to finish. Today there is one queue, `classify-ticket`.

## User management

Admins manage accounts on the Users page (`/users`; the API checks the role on every call):

- **Create** an agent with a name, email and initial password (`POST /api/users`).
- **Edit** a user's name and email, and optionally set a new password (`PATCH /api/users/:id`).
- **Delete** an agent (`DELETE /api/users/:id`): a soft delete. Their sessions end, their open and resolved tickets go back to the unassigned queue, and closed tickets keep them as the assignee for the record. Their email stays taken. Admins can't be deleted.

Agents don't see the Users item and are sent home from `/users`. Everyone has an Account page (who they are) and a Settings page (light, dark or system theme).

## Scripts

All scripts run across the workspace through Turborepo:

| Command              | What it does                                               |
| -------------------- | ---------------------------------------------------------- |
| `pnpm dev`           | Run all apps in watch mode                                 |
| `pnpm build`         | Build all packages                                         |
| `pnpm lint`          | Lint with oxlint                                           |
| `pnpm typecheck`     | Type-check all packages                                    |
| `pnpm test`          | Run unit tests (Vitest)                                    |
| `pnpm test:coverage` | Unit tests with coverage; fails below 80% in any package   |
| `pnpm e2e`           | Run the Playwright tests (see below)                       |
| `pnpm format`        | Format with Prettier (`pnpm format:check` only checks)     |
| `pnpm db:up / down`  | Start / stop Postgres                                      |
| `pnpm db:migrate`    | Create and apply a migration (Prisma)                      |
| `pnpm db:generate`   | Regenerate the Prisma client                               |
| `pnpm db:seed`       | Seed the admin, dev agents and sample tickets (idempotent) |
| `pnpm db:studio`     | Open Prisma Studio                                         |

Run a script in one package with `--filter`, e.g. `pnpm --filter @helpdesk/api test:e2e` (the API e2e tests; they need Postgres running).

## Tests and CI

- **Unit tests** (Vitest) sit beside the code in the API (`*.spec.ts`) and in `test/` folders in the web app and the shared package. Coverage must stay at 80% or more in every package.
- **API e2e tests** (`apps/api/test/`) run the whole NestJS app against Postgres.
- **Playwright tests** (`apps/e2e/`) cover sign-in, route guards, the ticket list, ticket page and replies, and creating, editing and deleting users, against production builds (see below).
- **CI** (`.github/workflows/ci.yml`) runs format, lint, typecheck, unit tests, coverage, build, the API e2e tests, the Playwright tests, and builds and smoke-tests both Docker images. Every job must pass before a pull request can merge into `main`.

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

## Docker

A multi-stage [`Dockerfile`](Dockerfile) builds two production images:

```bash
docker build --target api -t helpdesk-api .   # Node: the API, including its background jobs (port 3000)
docker build --target web -t helpdesk-web .   # nginx: the static web app, proxying /api to API_UPSTREAM (port 80)
```

- **The API image** needs the production environment variables above, with `NODE_ENV=production` already set.
- **The web image** serves the security headers in `apps/web/security-headers.conf`, including the Content-Security-Policy, and forwards `/api` to `API_UPSTREAM` (default `http://api:3000`).
- **Migrations:** the images don't run them yet. Apply them before starting a new version with `pnpm --filter @helpdesk/api db:deploy` against the production database, then run `pnpm db:seed` once with your own admin values.

The app isn't deployed anywhere yet (plan phase 9).

## Notes

- **TypeScript is pinned to 6.0.x** (in the `catalog` in `pnpm-workspace.yaml`). TypeScript 7 has no JS API yet, which the NestJS CLI requires.
- **Shared dependency versions** live in the pnpm `catalog`. Reference them with `"catalog:"` in a `package.json`.
- **Dependency install scripts are blocked** by pnpm 11 unless listed under `allowBuilds` in `pnpm-workspace.yaml` (currently only Prisma's).
- **Prisma 7:** the schema is in `apps/api/prisma/`, the config (database URL) in `apps/api/prisma7.config.ts`, and the client is generated into `apps/api/src/generated/prisma/` (gitignored, regenerated automatically by Turbo).
- **Postgres runs on host port 5433** to avoid clashing with other local Postgres instances on 5432.
- **`@helpdesk/shared` is a compiled package.** Its `dist/` is built before the apps start; `pnpm dev` keeps it rebuilding in watch mode.
- **shadcn/ui components** are added from `apps/web`: `pnpm dlx shadcn@latest add <component>`.
