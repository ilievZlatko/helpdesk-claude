# Helpdesk

AI-powered ticket management system: support emails become tickets that are classified, summarized, and answered with AI help. Background and decisions are in:

- [project-scope.md](project-scope.md): problem, features, statuses, categories, roles
- [tech-stack.md](tech-stack.md): stack choices and architecture
- [implementation-plan.md](implementation-plan.md): phased task list. Check off tasks (`- [x]`) as they are completed.

## Documentation: use Context7

Most libraries in this repo are newer than your training data: NestJS 12, Vite 8, React 19, Tailwind 4, Vitest 5, Zod 4, pnpm 11, Turborepo 2, TypeScript 6. **Before writing or changing code that uses a library API, look up the current docs with the Context7 MCP tools**: resolve the library ID first, then fetch its docs for a focused topic. Don't rely on memory for configuration formats, CLI flags, or APIs.

- Use Context7 when adding a new dependency, using an API you haven't used in this repo yet, or when something behaves differently from what you expect.
- If Context7 is unavailable, fall back to the library's official docs (e.g. https://docs.nestjs.com/llms.txt) and say so.
- Check current package versions with `npm view <pkg> version` rather than assuming.

## Repository layout

pnpm workspace + Turborepo monorepo:

```
apps/api         NestJS 12 backend (ESM). Read apps/api/AGENTS.md before working here.
apps/web         React 19 + Vite 8 + Tailwind 4 + shadcn/ui + TanStack Query
apps/e2e         Playwright end-to-end tests against both apps (own ports and database)
packages/shared  Zod schemas, enums, and types shared by api and web (@helpdesk/shared)
```

## Commands

Run from the repo root:

```bash
pnpm dev          # shared (watch) + api (:3000) + web (:5173)
pnpm build
pnpm lint         # oxlint
pnpm typecheck
pnpm test         # Vitest, all packages
pnpm test:coverage # Vitest with coverage; fails below 80% (lines/statements/functions/branches) in any package
pnpm format       # Prettier
pnpm db:up        # Postgres in Docker (docker-compose.yml), host port 5433
pnpm db:migrate   # prisma migrate dev (create + apply a migration)
pnpm db:generate  # regenerate the Prisma client
pnpm db:seed      # ensure the admin (ADMIN_EMAIL/ADMIN_PASSWORD) + dev agents and sample tickets (SEED_USER_PASSWORD); idempotent
pnpm db:studio    # Prisma Studio
pnpm --filter @helpdesk/api test:e2e   # needs Postgres running
pnpm e2e          # Playwright (apps/e2e): builds, resets helpdesk_test, runs; needs Postgres + `pnpm --filter @helpdesk/e2e install-browsers` once
```

Before calling a task done, run `pnpm lint && pnpm typecheck && pnpm test:coverage` (and `pnpm build` for config or dependency changes). CI requires every job in `.github/workflows/ci.yml` to pass before a PR can merge into `main` (branch protection); renaming a job means updating that rule.

## Conventions

- **TypeScript is pinned to 6.0.x** via the pnpm `catalog` in `pnpm-workspace.yaml`. Do not upgrade to TypeScript 7: it has no JS API, which the NestJS CLI needs.
- **Shared versions:** dependencies used by several packages go in the `catalog` and are referenced as `"catalog:"`.
- **pnpm 11 supply-chain settings:** don't add `minimumReleaseAgeExclude` entries or loosen policies to get a just-released version. Widen the version range instead. Packages with install scripts must be approved under `allowBuilds` in `pnpm-workspace.yaml`. Read a package's install script before approving it.
- **Shared code:** schemas and types used by both apps belong in `packages/shared`, defined with Zod. Like the web app, it is organized in feature modules: `src/modules/<module>/<name>.ts` (`auth`, `email`, `health`, `tickets`, `users`), with tests in the module's `test/` folder (`src/modules/<module>/test/<name>.test.ts`). `src/index.ts` is the package's only entry point and re-exports every module file, so apps always import from `@helpdesk/shared`; add new files there. It is a compiled package (`dist/`), so relative imports inside it end in `.js`.
- **API (NestJS):**
  - ESM: relative imports end in `.js`, and there is no `__dirname` (use `import.meta.dirname`).
  - Code is organized as feature modules (`src/<feature>/<feature>.module.ts`), and all routes live under the global `/api` prefix.
  - Validate requests with Zod schemas from `@helpdesk/shared` via NestJS's built-in `StandardSchemaValidationPipe`; don't use `class-validator` or `nestjs-zod`.
  - Document every route for Swagger (`/api/docs`, served outside production; `src/api-docs.ts`): `@ApiOperation({ summary })`, the success response with the shared response schema (`@ApiOkResponse({ standardSchema: … })`), and the error statuses it returns (`@ApiNotFoundResponse`, …). Request bodies and parameters declared with `{ schema }` are picked up automatically. Controllers that need a session carry `@ApiCookieAuth(SESSION_AUTH)`.
  - Environment variables are validated in `src/config/env.ts`. Add every new variable there and to `.env.example`.
  - Slow or retryable work (AI calls, sending email) runs as a background job, never inside the request: declare the queue and its retry policy in `src/jobs/queues.ts`, enqueue with `JobsService.send()`, and register the worker with `JobsService.work()` in `onApplicationBootstrap` (pg-boss, stored in Postgres).
  - Auth is better-auth (`src/auth/auth.ts`) through `@thallesp/nestjs-better-auth`. Every route needs a session by default (global `AuthGuard`); mark public routes with `@AllowAnonymous()` and read the session with `@Session()`. The app is created with `bodyParser: false` (in `main.ts` and in e2e tests). Better-auth's own routes live under `/api/auth/*`. Sign-up is disabled (internal tool); create users through the seed (`prisma/seed-users.ts`) or the admin plugin, not the sign-up route. Roles are `admin | agent` (better-auth admin plugin). Use the `UserRole` enum from `@helpdesk/shared` (`UserRole.Admin`, `UserRole.Agent`) instead of string literals; protect admin-only routes with `@Roles([UserRole.Admin])`. Sign-in rate limiting (stored in Postgres) is on only when `NODE_ENV=production`, so dev and all test runs never hit it; tests that need it build their own auth instance with `NODE_ENV: 'production'` (see `test/rate-limit.e2e-spec.ts`).
- **Database (Prisma 7, PostgreSQL):**
  - Use the stable Prisma 7.x line. npm's `latest` tag for the `prisma` CLI points at an 8.0 release candidate, so always install with an explicit `@^7` range.
  - Schema: `apps/api/prisma/schema.prisma`. Config, including the database URL: `apps/api/prisma7.config.ts`, which loads `.env` via `dotenv`. Prisma 7 does not load `.env` itself.
  - The client is generated into `apps/api/src/generated/prisma/` (gitignored). Import it from `../generated/prisma/client.js`, never from `@prisma/client`. Turbo runs `db:generate` before `dev`, `build`, `lint`, `typecheck`, and `test`.
  - Access the database through the global `PrismaService` (`src/prisma/`). It connects with the `@prisma/adapter-pg` driver adapter.
  - After changing the schema, run `pnpm db:migrate --name <change>`. In Prisma 7, `migrate dev` no longer runs `generate` or seed scripts, so run `pnpm db:generate` yourself if needed. Commit the generated `prisma/migrations/` folder.
  - Local Postgres listens on host port **5433**; port 5432 is used by another project on this machine.
- **Web:**
  - Import with the `@/` alias (`@/components/...`).
  - Get server state with TanStack Query and validate API responses with the shared schemas. Call the API with axios through `apiClient` / `getJson` in `src/lib/api.ts` (not `fetch`): `getJson(url, schema)` turns failures into `HttpError` (with the status) or `InvalidResponseError`, which the app's QueryClient (`src/lib/query-client.ts`) uses to skip retries that can't help. In tests, stub requests with the helpers in `src/test/api-mocks.ts` (`mockApiGet`, `apiResponse`, `apiErrorResponse`, `apiNetworkError`), and render components that use TanStack Query with `renderWithQuery` from `src/test/render-with-query.tsx` (a fresh client per test, retries off; it returns the `queryClient` too). better-auth's client (`authClient`) keeps its own HTTP layer.
  - Lists the server sorts, filters and pages (e.g. tickets) use `ServerDataTable` (`src/components/server-data-table.tsx`, TanStack Table in manual mode; column `meta` and features in `src/lib/server-table.ts`): the caller keeps the state in the URL and passes the page it fetched. It renders a table or a grid of cards (`view`); the Table/Cards switch (`ViewModeToggle`, choice kept with `useStoredViewMode` from `src/lib/view-mode.ts`) goes in the `PageHeader` `actions`, and only the table view sits in a `Card`.
  - Add UI components from `apps/web` with `pnpm dlx shadcn@latest add <component>`; components in `src/components/ui` are generated and can be edited.
  - Icons: Phosphor (`@phosphor-icons/react`). Use the `…Icon` export names (`BellIcon`, not the deprecated `Bell`) and the `Icon` type for icon props. `lucide-react` is not installed: shadcn's `new-york` registry still generates `lucide-react` imports even though `components.json` sets `iconLibrary: "phosphor"`, so after `shadcn add`, swap those imports to their Phosphor equivalents (e.g. `ChevronDownIcon` → `CaretDownIcon`, `XIcon` → `XIcon`).
  - Pages (one per route) are single files, `src/pages/<name>.page.tsx` (e.g. `login.page.tsx`), imported as `@/pages/<name>.page` (no folder or `index.ts`), with their tests in `src/pages/test/<name>.page.test.tsx`. Name pages so they're easy to tell apart (e.g. `tickets.page.tsx` for the list, `ticket-details.page.tsx` for one ticket). They stay thin and compose pieces from modules. Modules never import pages. Something only one page uses can stay in that page's file; once it grows or is reused, move it into a module.
  - Code is organized in feature modules under `src/modules/<module>/` (`auth`, `routes`, `layouts`, `search`, `theme`, `tickets`, `users`). A module's files sit directly in its folder (`<name>.tsx`, plain `.ts` for non-UI code), and its tests go in the module's `test/` folder (`src/modules/<module>/test/<name>.test.tsx`). There are no `index.ts` barrels: import the file itself, e.g. `@/modules/auth/login-form`, and use relative paths (`./theme`) inside the same module.
  - Components a module uses only internally go in `src/modules/<module>/components/`; don't import those from outside the module. Avoid circular dependencies between modules (today: `routes` depends on `auth`; `layouts` on `auth` and `theme`; `users` on `auth`; `tickets` on `layouts`; `search` on `tickets`). When a module that others depend on needs something from one that depends on it, pass it in instead: `App.tsx` gives `AppLayout` its search field as the `search` prop. `src/components/ui` and `src/hooks` (shadcn) stay flat because the shadcn CLI writes there. App components that don't belong to a module (e.g. `login-background.tsx`) go directly in `src/components/<name>.tsx`.
  - In dev, the Vite server proxies `/api` to the API, so use relative `/api/...` URLs. The proxy target defaults to `http://localhost:3000` and can be changed with `API_PROXY_TARGET` (the Playwright run uses this for `vite preview`).
  - Theme: light / dark / system via `ThemeProvider` (theme module, `src/modules/theme/`; state in `theme.ts`), which toggles the `dark` class on `<html>`. Style dark mode with theme tokens (`bg-background`, `text-muted-foreground`, …) or `dark:` variants. An inline script in `index.html` applies the saved theme before first paint; keep its storage key in sync with `THEME_STORAGE_KEY`.
  - Auth (`src/modules/auth/`) uses the better-auth React client (`auth-client.ts`): `authClient.useSession()`, `signIn.email()`, `signOut()`. Routes are declared in `src/App.tsx` with React Router; pages that need a session go under `<RequireAuth />` (routes module) inside `AppLayout` (layouts module); the login page goes under `<RequireGuest />`. Role-restricted pages go under `<RequireRole roles={[UserRole.Admin]} />` inside `<RequireAuth />` (it sends other users home); hide links to them from users without the role. This is UI only: the API enforces roles itself.
- **Tests:** Vitest everywhere (`vi.fn()`, not `jest.fn()`). Unit tests sit next to the code in api (`*.spec.ts`); in web and shared they go in a `test/` folder beside the code (`*.test.ts(x)`): the module's (`src/modules/<module>/test/`), and in web also `src/pages/test/` and `src/lib/test/`. Cover changed behavior with focused tests.
- **Playwright (`apps/e2e`):** don't write or fix Playwright tests in the main session; delegate them to the `e2e-test-writer` agent (`.claude/agents/e2e-test-writer.md`), which holds the conventions for these tests and runs them against the isolated `helpdesk_test` database.
  - **When:** rely mostly on unit tests; write e2e tests only when necessary, never for what unit tests can easily cover (sorting/filter logic, URL state, rendering states, component interactions against a mocked API). Use the agent for a short happy path of a new or changed user-facing flow (sign-in, user management, tickets, replies, settings), role guards across UI and API, a flow from `implementation-plan.md` (e.g. 9.8), and when a Playwright test fails or flakes, locally or in CI's `e2e` job.
  - **What to tell it:** the flow or page to cover; which roles can and can't use it; the expected outcome and the failure cases that matter; the files or branch that changed. For a failing test, include the test name and the error or CI log.
  - **Afterwards:** it writes only under `apps/e2e/` and doesn't commit, so review its changes and include them in your own commit. If its report lists app changes it needs (e.g. a control without an accessible name) or app bugs it found, make those changes in the app and then run it again. Relay its results to the user, including failures. Check off plan tasks only after the user agrees.
- **XSS / security headers:** email content (subjects, names, bodies) is untrusted.
  - Render it as React text, which escapes it. Never render an email's `htmlBody` or other HTML from users, and don't use `dangerouslySetInnerHTML`. Lint enforces `react/no-danger` and `react/jsx-no-script-url`; shadcn's `chart.tsx` is the only exception, and it only writes static theme CSS. If email HTML ever has to be shown, sanitize it (DOMPurify) and put it in a sandboxed `<iframe>`, and ask first.
  - HTML the API builds for outgoing email escapes the text (`textToHtml`).
  - The web app's Content-Security-Policy and other headers live in `apps/web/security-headers.conf`. nginx includes it in production, and `vite preview` reads it, so the Playwright run checks it. The dev server doesn't send them: hot reload needs inline scripts.
  - The policy allows scripts only from the app's own origin: no inline `<script>`, no `eval`. Put scripts in files (e.g. `public/theme-init.js`). Adding an outside origin (images, fonts, APIs) means updating the policy.
  - The API sets its own headers with helmet (`src/security-headers.ts`, called in `main.ts`).
- **Formatting:** Prettier with single quotes and trailing commas. Run `pnpm format` before finishing.

## Design language (web)

The app looks and feels like a current Apple (macOS Tahoe / iOS 26) app, including Liquid Glass. Follow this for all new UI. The reference screens are the login page, the tickets page (table and card view) and the users page. The tokens live in `src/index.css`.

- **Use the tokens, not raw colours:** `bg-background`, `bg-card`, `text-muted-foreground`, `bg-fill`, `text-tint`, `bg-system-*`/`text-label-*`, … so both themes stay consistent. Avoid Tailwind palette colours (`slate-*`, `blue-*`, …) in components.
- **Font:** Apple's system font stack (`--font-sans`: SF Pro on Apple devices). Page titles are large titles (`PageHeader`: 2rem bold); headings have slightly tight tracking.
- **Light theme:** iOS grouped background (`#F2F2F7`) with white cards; text `#1D1D1F`, secondary text `#6E6E73`.
- **Dark theme is Apple graphite:** true-black background, `#1C1C1E` cards, `#2C2C2E` raised surfaces, neutral grays. Cards in dark mode use a faint white ring instead of a shadow.
- **Blue:** `--primary` (`#0071E3`) fills buttons and passes WCAG AA with white text in both themes; Apple's lighter system blue (`#007AFF`/`#0A84FF`) is only for focus rings and tinted fills (`bg-system-blue/12`). Blue text and icons use `text-tint` (`#0066CC` light, `#409CFF` dark), which passes AA.
- **Status colours:** tinted capsules, no borders: `bg-system-{blue,green,orange,red}/12–20` with `text-label-{blue,green,orange,red}` (AA-safe text shades), gray as `bg-fill`. Keep an icon or dot next to colour where meaning matters.
- **Shapes:** buttons are pills (`rounded-full`); inputs and selects are filled (`bg-fill`, no border, `rounded-[0.625rem]`) with a soft blue focus ring; cards `rounded-2xl` glass; menus, popovers and dialogs `rounded-xl`/`rounded-2xl` with `shadow-apple-lg`. Hairline separators (`border-border`), no heavy borders.
- **Liquid Glass:** the `glass` utility (clear: translucent, strongly blurred and saturated, a soft top sheen, a bright specular rim, a hairline edge and a floating shadow) for the sidebar panel, the toolbar capsules, segmented controls, cards and the login panel; `glass-thick` (more opaque) for menus, popovers, selects and dialogs, which hold text. Cards are glass too (the team's choice, so every page matches the shell): `Card` uses `glass` by default, and so do the ticket cards; what sits inside a card (tables, forms, text) keeps the normal text and fill tokens. Glass needs something behind it: signed-in pages sit on `AppWallpaper` (soft, fixed colour fields), the login page on `LoginBackground`. When a component's own background or shadow fights the utility, use the important form (`glass!`). With "Reduce transparency" on, the glass tokens turn opaque (`prefers-reduced-transparency` in `index.css`). Menu items highlight like macOS: blue fill with white text.
- **Concentric shapes:** nested rounded shapes share a centre: a container's radius is its child's radius plus the padding between them (e.g. the sidebar panel `rounded-[1.375rem]` around `rounded-xl` items, capsules `rounded-full` around round buttons).
- **Controls:** primary = filled blue pill; `outline` = gray-filled pill (Apple's gray button); `secondary` = blue-tinted pill; `ghost` = no fill until hover. Choices between views use a segmented control (`ViewModeToggle`: gray track, raised selected segment).
- **Layout:** a dashboard, not a website: the header and page content span the full width with modest side padding (`px-4 sm:px-8`), no centered `max-w-*` container. Forms and long text can keep a readable max width, left-aligned.
- **Shell:** a collapsible left sidebar (shadcn `Sidebar`, `variant="floating"`, `collapsible="icon"`, in `modules/layouts/app-sidebar.tsx`) floating as a glass panel over the wallpaper, with the app icon (`AppIcon`: iOS-style blue squircle) and name on top, the navigation below (selected item: gray fill, blue icon), and Sign out pinned to the bottom. A sticky, transparent toolbar of floating glass capsules that content scrolls under (no background band behind them; it would end at the sidebar and leave a seam): the sidebar toggle (left), a centered glass search field (`GlobalSearch`, `modules/search/global-search.tsx`, passed to `AppLayout` as `search`: Spotlight-like ticket search as you type, debounced, with a glass results menu, ↑/↓/Enter/Esc, Enter with nothing chosen opens `/tickets?search=…`, and ⌘K / Ctrl+K to focus it), and, on the right, one capsule holding the notifications bell, a one-click theme switch (`modules/theme/theme-switch.tsx`: flips light/dark, follows the OS until first clicked), and the avatar menu (who is signed in, then Account → `/account`, Settings → `/settings`, Sign out; navigation and the theme stay out of it). Sign out uses Phosphor's `PowerIcon` everywhere. Header icon buttons share one style (`headerIconButton` in `app-layout.tsx`): round, borderless, filled only on hover, inside the capsules, 32px with a 16px icon, the same size as the avatar (Apple's gray monogram). Sign-out logic is shared via `useSignOut` (`modules/auth/use-sign-out.ts`). The sidebar is 14.5rem wide when expanded (set on `SidebarProvider` in `app-layout.tsx`). Navigation items live in `navItems` in `app-sidebar.tsx`; give an item `roles` to show it only to those roles.
- **Charts:** Recharts through shadcn's `ChartContainer` (`src/components/ui/chart.tsx`, glass tooltip). Colours come from the chart tokens in `index.css` (validated for contrast and colour blindness with the dataviz skill's validator; re-run it before changing them): `--chart-1..4` for categorical series in fixed order (colour follows the entity, never its rank), `--chart-ord-1..4` for ordered values (e.g. priority, low to high), `--chart-muted` for "none / other". Thin marks (2px lines, ≤24px bars with 4px rounded ends), faint area washes, hairline grids, one y-axis, a legend for two or more series, tooltips on hover and keyboard (`accessibilityLayer`), animations off with reduced motion (`useReducedMotion`), and a table view for every chart (`ChartCard`'s Chart/Table switch). Part-to-whole uses a tall segmented bar, not a donut. Filters (e.g. the dashboard period) sit in one row above everything they scope.
- **Lists:** server-driven lists use `ServerDataTable`; the table view sits in a card, card views sit directly on the page, and the Table/Cards switch goes in the `PageHeader` actions.
- **Login page:** a soft macOS-style wallpaper (`src/components/login-background.tsx`: large blurred blue/lavender/peach fields in light, deep blue/violet/teal in dark) behind a Liquid Glass panel (`glass!`, `rounded-[2rem]`), with the large app icon above. Inputs keep their background on autofill (`autofill-keep-bg` in `index.css`).
- **Motion and contrast:** short, eased transitions (~200ms); buttons press slightly (`active:scale`); decorative motion is slow and wrapped in `motion-safe:`. Text on the wallpaper or glass must stay readable (e.g. `text-black/60 dark:text-white/65`).

## Secrets

- `.env` files are gitignored. Never commit secrets or print their values.
- The root `.env` holds local tool keys (e.g. `CONTEXT7_API_KEY`). The API's settings live in `apps/api/.env`.
