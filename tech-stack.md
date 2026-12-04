# Tech Stack

## Overview

TypeScript end to end, organized as a monorepo so the API and UI can share types, enums, and validation schemas. PostgreSQL is the single source of storage (data, sessions, and background jobs).

| Layer                      | Choice                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Monorepo                   | pnpm workspaces + Turborepo                                                          |
| Frontend                   | React + Vite, Tailwind CSS, shadcn/ui, React Router, Phosphor icons                  |
| Data fetching / tables     | TanStack Query, TanStack Table                                                       |
| Charts                     | Recharts, through shadcn/ui's `chart` component                                      |
| Forms                      | React Hook Form + Zod                                                                |
| Backend                    | NestJS                                                                               |
| Database / ORM             | PostgreSQL + Prisma                                                                  |
| Validation                 | Zod (shared schemas, used in NestJS via the built-in `StandardSchemaValidationPipe`) |
| Authentication             | better-auth (email/password, database sessions; see below)                           |
| Background jobs            | pg-boss (Postgres-backed queue)                                                      |
| Email (inbound + outbound) | Postmark (or SendGrid / Mailgun)                                                     |
| AI                         | Claude via `@nestjs/ai` (Vercel AI SDK + `@ai-sdk/anthropic`); Opus 5.5, Haiku 5.5   |
| Testing                    | Vitest (unit / API), Playwright (end-to-end)                                         |
| Linting / formatting       | oxlint, Prettier                                                                     |
| Language                   | TypeScript 6.0.x (pinned until NestJS tooling supports TypeScript 7)                 |
| Deployment                 | Docker, on Railway / Render / Fly.io with managed Postgres                           |

## Monorepo Structure

```
helpdesk/
├── apps/
│   ├── api/          # NestJS backend (REST API, webhooks, background workers)
│   └── web/          # React + Vite frontend
├── packages/
│   └── shared/       # Shared Zod schemas, enums, and TypeScript types
├── turbo.json
├── pnpm-workspace.yaml
└── package.json
```

- **`packages/shared`** holds anything both sides need: ticket status and category enums, request/response schemas, and DTO types. The API validates requests with these schemas and the UI uses the same schemas for forms.
- **Prisma lives in `apps/api`.** The generated Prisma client stays on the backend; the UI only sees the shared types.
- **Turborepo** handles running `dev`, `build`, `lint`, and `test` across packages with caching.

## Backend (NestJS)

Organized into feature modules:

| Module                | Responsibility                                          |
| --------------------- | ------------------------------------------------------- |
| `AuthModule`          | better-auth routes and global guard (library module)    |
| `UsersModule`         | Current user (`/users/me`), agent management (admin)    |
| `TicketsModule`       | Ticket CRUD, filtering, sorting, status changes         |
| `EmailModule`         | Inbound email webhook, outbound replies, threading      |
| `AiModule`            | Classification, summaries, suggested replies via Claude |
| `KnowledgeBaseModule` | Knowledge base content used by the AI                   |
| `JobsModule`          | pg-boss setup and background workers                    |

NestJS integrates with Prisma through a `PrismaService` provided via a global `PrismaModule`.

## Authentication: better-auth

- **[better-auth](https://better-auth.com)** handles sign-in, sign-out and sessions with email/password. The instance is built in `apps/api/src/auth/auth.ts`.
- **Database sessions:** better-auth stores sessions in the Postgres `session` table through its Prisma adapter, and uses the `user`, `account` and `verification` tables alongside it. There is no secondary storage and no cookie cache, so each request checks the session against the database. Sign-out deletes the session row.
- **Cookie:** a signed session token cookie, `httpOnly` and `SameSite=Lax`, and `Secure` when `BETTER_AUTH_URL` is https. Requests that change state are checked against `trustedOrigins` (`WEB_ORIGIN`) to prevent CSRF.
- **Passwords** are hashed with scrypt, better-auth's default.
- **Rate limiting:** better-auth's limiter is on everywhere except automated tests (sign-in: 3 attempts per 10 seconds per client IP), stored in the Postgres `rate_limit` table so it holds across API instances. The client IP comes from `CLIENT_IP_HEADER` (a header set by the hosting platform) or from `X-Forwarded-For` behind `TRUSTED_PROXIES`; production requires one of them so a forged header can't bypass the limit.
- **Production checks:** `src/config/env.ts` rejects the published dev credentials (`SEED_USER_PASSWORD` set, an `@example.com` admin, a default or short admin password) when `NODE_ENV=production`, and requires `NODE_ENV=production` when `BETTER_AUTH_URL` is https.
- **Routes:** better-auth serves its own endpoints under `/api/auth/*`, for example `POST /api/auth/sign-in/email`, `POST /api/auth/sign-out` and `GET /api/auth/get-session`.
- **No self-service sign-up:** this is an internal tool, so `emailAndPassword.disableSignUp` is on. `POST /api/auth/sign-up/email` returns 400 `EMAIL_PASSWORD_SIGN_UP_DISABLED`. For now, accounts come from the seed script (`pnpm db:seed`); later the admin will create them.
- **NestJS integration:** [`@thallesp/nestjs-better-auth`](https://github.com/ThallesP/nestjs-better-auth). Its `AuthModule` (wired in `app.module.ts`) mounts the handler and registers a global `AuthGuard`, so every route needs a session unless it is marked `@AllowAnonymous()` or `@OptionalAuth()`. Read the session with `@Session()`. Nest's body parser is disabled in `main.ts`, and the module re-adds it for non-auth routes.

### Roles

- Roles come from better-auth's **admin plugin**. `user.role` is a Postgres enum, `admin | agent`, and defaults to `agent`.
- In code, use the `UserRole` enum from `@helpdesk/shared` (`UserRole.Admin`, `UserRole.Agent`; schema: `userRoleSchema`). It is a const object, so its values are the plain strings the database stores. A test in `apps/api` checks that it matches the Prisma enum.
- **Admin:** guaranteed by the seed from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Admins can use the plugin's endpoints under `/api/auth/admin/*`: create, list and ban users, revoke sessions, and set roles.
- **Agent:** works on tickets and has no admin permissions.
- Admin-only Nest routes use `@Roles([UserRole.Admin])` from `@thallesp/nestjs-better-auth`.

## Email

- **Inbound:** the email provider receives mail at the support address and POSTs it to a webhook on the API. The webhook stores the ticket and enqueues an AI job, then returns immediately.
- **Outbound:** replies are sent through the same provider's API.
- **Threading:** student replies are matched to existing tickets using the `Message-ID` / `In-Reply-To` / `References` headers.

## AI (Claude API)

```
Email → webhook → create ticket (status: open) → enqueue job
                                                   ↓
                  Worker: one Claude call → { category, summary, draft_reply }
                                                   ↓
                       Save to ticket → agent reviews / sends
```

- **Library:** `@nestjs/ai` (`AiModule` in `app.module.ts`, options in `src/ai/ai-options.ts`), which runs on the Vercel AI SDK with the `@ai-sdk/anthropic` provider. Services inject `AiService` and call models by name; it adds timeouts, retries, fallback models, and per-call token usage and cost (logged by `onUsage`). Tests use `FakeModel` from `@nestjs/ai/testing`. The key is `ANTHROPIC_API_KEY` (optional: AI endpoints answer 503 without it).
- **Models:** `claude-haiku-5-5` (the `fast` model, $0.10 / $0.50 per million tokens), with thinking off and low effort, for classification and quick on-demand tasks; `claude-opus-5-5` is kept in mind for drafts in the background job (Phase 5/6) if Haiku's are not good enough:
  - **Classify** new tickets in the background (`TicketClassificationService`, `classify-ticket` queue): the inbound webhook queues a job after saving a new ticket and returns at once; the worker sends the subject and the student's first email (cut at 4,000 characters, marked as untrusted data) and saves `category` only while the ticket is still unclassified, so an agent's choice wins. About $0.00007 a ticket (~650 tokens in, ~12 out). Haiku was chosen over Opus for cost (a three-way choice from one email needs no reasoning); measure it with the evaluation set (5.10) before relying on it.
  - **Polish** in the reply form (`POST /api/tickets/:id/replies/polish`): rewrites the agent's draft into a polite, professional, signed email like a senior support lead would. It sends the draft, the student's name, the ticket subject and the signature (agent + `SUPPORT_NAME`), never the student's email body, and is told to add no facts or promises.
  - **Summarize** below the thread (`POST /api/tickets/:id/summary`): a structured summary (`generateObject`: overview, up to 5 key points, next step), made fresh on every click and never saved. It sends the ticket's details and its thread (the first email and the latest 29, each cut at 4,000 characters), marked as untrusted data, never instructions. About $0.0003 a summary.
- **Planned: one call per ticket** returns category, summary, and draft reply together (today the category comes from its own small call, above). This uses structured outputs (`output_config.format`) with a JSON schema; `category` is an enum of `general_question | technical_question | refund_request`.
- **Knowledge base:** to start, the whole knowledge base goes in the system prompt with **prompt caching**, so no vector database is needed. If it grows too large for that, move to retrieval with pgvector.
- **No Batch API:** it adds latency, and fast responses are the point of the system.
- **Async processing:** AI calls run in pg-boss workers with retries, never inside the webhook request. pg-boss keeps its jobs in Postgres (its own `pgboss` schema, created on start; Prisma doesn't manage it). `JobsModule` (`src/jobs/`) starts it, creates the queues listed in `queues.ts` with their retry policies, and stops it gracefully on shutdown; services enqueue with `JobsService.send()` and register workers with `JobsService.work()` in `onApplicationBootstrap`.

## Ticket Model (summary)

- **Status:** `open` | `resolved` | `closed`
- **Category:** `general_question` | `technical_question` | `refund_request`
- **Priority:** `low` | `normal` | `high` | `urgent` (default `normal`). Declared in that order: Postgres sorts enums by declaration, so sorting by priority descending puts urgent first.
- **Assignee:** optional; the agent working on the ticket. Unassigned tickets form the shared queue.

Both are Postgres enums in Prisma and are mirrored in `packages/shared`.
