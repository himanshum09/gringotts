# Fin-Folio — Decisions

> Short log of domain and architecture decisions. **Read before touching domain logic** (money, categories, auth, transfers).
> Don't contradict an entry without adding a new dated entry that supersedes it. Newest entries at the bottom of each section.

## Data model

- **IDs**: UUIDv7 primary keys (`uuidv7()` via `$defaultFn`); branded ID types in `packages/db/src/types.ts` used at system boundaries.
- **Naming**: `snake_case` in DB, `camelCase` in TS. Timestamps are `timestamptz`; `updatedAt` uses `$onUpdate`.
- **FKs**: always explicit `onDelete`/`onUpdate`. Owned children cascade; optional references `set null`.
- **Migrations**: never run on app startup; generated with `pnpm db:generate <verb_name>`; never edit applied migrations; always commit SQL + snapshot + journal.
- **Money**: `numeric(18,2)`. Transaction `amount` is **always positive**; direction is carried by `type` (`debit` | `credit`).
- **Account balance** (`financial_accounts.balance`): stored, **negative for owed money** (loan, credit_card). Must be updated atomically with transactions (`db.transaction`). `credit_limit` only for `credit_card`.
- **Transaction currency** may differ from account currency (foreign spend). `date` is the user-editable calendar date; `status` defaults to `posted` (manual), `pending` for imports.
- **Dedup**: unique `(financial_account_id, reference_id)` where `reference_id IS NOT NULL` for bank imports.
- **`transactions.user_identity_id` is denormalized** (also reachable via account) to avoid joins in cross-account queries — services must keep it consistent with the account's owner.

### Categories (2026-12-04)

- System categories: `is_system = true`, `user_identity_id IS NULL`. User categories: `is_system = false`, `user_identity_id` set.
- Enforced by CHECK `chk_transaction_categories_system_ownership`. Names unique per namespace (partial unique indexes).
- Subcategories via self-FK `parent_category_id` (`set null` on parent delete).
- System categories are seeded idempotently (`pnpm db:seed`); API must never allow mutating/deleting `isSystem` rows.
- **API behavior (2026-12-06)**: `/api/categories` (guarded by `SessionAuthGuard`) exposes `GET /` (`?view=tree|flat&scope=all|system|user`, default `tree` + `all`; orphans whose parent is outside the filtered scope are promoted to roots), `GET /:id`, `POST /` (`201`, creates user category; `parentCategoryId` may reference a system or user-owned category), `PATCH /:id` (`200`, `.strict()`, blocks self-parent and multi-hop circular hierarchies with `400`), and `DELETE /:id` (`204`, relies on DB `ON DELETE SET NULL` to promote children to roots). Attempting to `PATCH` or `DELETE` a system category returns `403 Forbidden`; accessing another user's private category returns `404 Not Found`; duplicate user category names return `409 Conflict`.

### Transfers (2026-12-04)

- A transfer between a user's own accounts = **two transactions** (a `debit` on source, a `credit` on destination) linked by `transfer_transaction_id` (each points to the other; 1:1 via partial unique index; cannot point to itself).
- Both legs must be created, edited, and deleted **together in one DB transaction**. FK is `set null` on delete as a safety net only.
- Income/expense analytics **must exclude** rows where `transfer_transaction_id IS NOT NULL`.
- DB does **not** enforce reciprocity (A→B implies B→A) or same-user/currency; the service layer must.
- **API & balance rules (2026-12-06)**: `/api/transactions` (guarded by `SessionAuthGuard`) exposes `GET /` (filtered/paginated), `GET /summary/monthly` (`?month=YYYY-MM&accountId=&currency=`, `posted` non-transfer rows grouped by currency with `totalIncome`, `totalExpenses`, `netSavings`, `savingsRate`, and category breakdowns), `POST /transfers` (`201`, creates reciprocally linked debit/credit legs in one DB transaction enforcing same-user, active accounts, and same currency), `GET /:id`, `POST /` (`201`), `PATCH /:id` (`200`, syncs both legs on transfer edits; blocks changing account/type/currency/referenceId on transfers), and `DELETE /:id` (`204`, deletes both legs on transfers). Only `status = 'posted'` transactions affect `financial_accounts.balance` (`+amount` for `credit`, `-amount` for `debit`), applied atomically via `AccountsRepository.adjustBalanceByIdAndUser` (`balance = balance + delta::numeric`) inside the same DB transaction. Duplicate `(financialAccountId, referenceId)` returns `409 Conflict`.

### Financial Accounts & Net Worth (2026-12-06)

- **Endpoints** (`/api/accounts`, all guarded by `SessionAuthGuard`): `GET /` (list user's active accounts; optional `?includeInactive=true&type=...`), `GET /summary` (Assets vs Liabilities / Net Worth summary grouped by currency), `GET /:id`, `POST /` (`201`), `PATCH /:id` (`200`), `DELETE /:id` (`200` soft-archives via `isActive = false` so historical transactions remain intact; can reactivate via `PATCH` `{ isActive: true }`).
- **Ledger integrity on `PATCH`**: `updateAccountSchema` uses `.strict()` and only permits `name`, `institutionName`, `creditLimit`, and `isActive` — never `balance`, `type`, or `currency` (balances change via transactions).
- **Credit limit rule**: `creditLimit` must be strictly `> 0` and is only permitted when `type === 'credit_card'`.
- **Net Worth calculation**: Active accounts are grouped by `currency` (never summing across currencies) and aggregated using exact integer-cent `BigInt` math (`accounts.money.ts`) to avoid JS floating-point drift. Assets = `savings_account`, `current_account`, `wallet`, `investment`; Liabilities = `credit_card`, `loan` (stored negative when owed, reported as positive `totalLiabilities = sum(-balance)` so `netWorth = totalAssets - totalLiabilities`).
- **Ownership isolation**: All single-account lookups/mutations filter by both `id` and `userIdentityId` and return `404 Not Found` when unmatched (never revealing another user's account ID).

### Monthly & Event / Multi-Month Budgets (2026-12-07; extended 2026-12-15)

- **Schema (`budgets`, migrations `0006_add_budgets` + `0008_add_event_budgets`)**: `period_type` (`budget_period_type` enum: `'monthly' | 'custom'`, default `'monthly'`) distinguishes recurring monthly budgets from custom multi-month/event budgets (e.g., Wedding, trips, renovations). `category_id IS NULL` represents an **overall** budget; non-null `category_id` represents a **category-specific** budget (`ON DELETE CASCADE`). `chk_budgets_period_consistency` enforces that `'monthly'` rows have `month` (`YYYY-MM`) with null `start_date`/`end_date`, while `'custom'` rows have non-empty `name`, `start_date`, `end_date` (`end_date >= start_date`), and `month IS NULL`. Partial unique indexes (`uq_budgets_user_month_currency_overall` and `uq_budgets_user_month_currency_category`) are scoped to `WHERE period_type = 'monthly'` so users can create multiple custom/event budgets freely.
- **Spent-vs-remaining calculation**: Counts only `posted`, non-transfer (`transfer_transaction_id IS NULL`) `debit` transactions in that budget's currency and date window (`[month start, month end]` for `'monthly'`, `[start_date, end_date]` for `'custom'`) using exact `BigInt` cents. Batch enrichment fetches the single bounding `[minFromDate, maxToDate]` transaction set once (no N+1) and filters per budget window in memory. Category budgets automatically **roll up** spending from all descendant subcategories. Status thresholds: `on_track` (< 80%), `warning` (80%–100%), `exceeded` (> 100%).
- **Endpoints (`/api/budgets`, guarded by `SessionAuthGuard`)**: `GET /` (`?month=YYYY-MM&currency=&periodType=monthly|custom|all`, default `monthly` for backwards compatibility), `GET /summary` (returns monthly `currencies` plus `eventBudgets`), `GET /:id`, `POST /` (`201`, monthly duplicate -> `409`), `PATCH /:id` (`200`, `.strict()`; monthly budgets allow `amount` only, custom budgets allow `amount`, `name`, `startDate`, `endDate` with merged `endDate >= startDate` validation), `DELETE /:id` (`204`). `AssistantToolsService.get_budget_status` also returns `eventBudgets`.

### Loans & EMI Details (2026-12-07)

- **1:1 extension schema (`loan_details`, migration `0007_add_loan_details`)**: Instead of adding nullable loan-only columns (`principal_amount`, `interest_rate`, `emi_amount`, `tenure_months`, `start_date`, `next_due_date`) onto `financial_accounts`, loan metadata lives in a separate `loan_details` table with a `UNIQUE` foreign key (`financial_account_id`, `ON DELETE CASCADE`). `LoansService.create` enforces that the linked `financial_accounts` row belongs to the current user (`404` otherwise), has `type === 'loan'` (`400` otherwise), and does not already have a `loan_details` row (`409`, backed by Postgres `23505`).
- **Progress & summary math (`BigInt` cents)**: `outstandingBalance = abs(balance)` when `financial_accounts.balance < 0` else `'0.00'`; `paidPrincipal = max(0, principalAmount - outstandingBalance)`; `repaymentProgressPct` is rounded to 2 decimals and clamped to `0–100`. `GET /api/loans/summary` aggregates active loans grouped by `currency` (`totalOutstandingDebt`, `totalPrincipal`, `totalPaidPrincipal`, `totalMonthlyEmi`, `activeLoanCount`) plus a chronologically sorted `upcomingDues` array across all active loans.
- **Endpoints (`/api/loans`, guarded by `SessionAuthGuard`)**: `GET /` (`?includeInactive=true|false`, default `false`), `GET /summary`, `GET /:id`, `POST /` (`201`), `PATCH /:id` (`200`, `.strict()`, blocks changing `financialAccountId`, validates `nextDueDate >= startDate` against merged values), `DELETE /:id` (`204`, deletes only the `loan_details` row while leaving the underlying `financial_accounts` row and its transactions intact).

### AI Finance Assistant — Tool Use (2026-12-10)

- **LLM provider (`@google/genai` + `LLM_PROVIDER` abstraction)**: Default provider is Google Gemini (`gemini-3.5-flash-lite` via `GEMINI_MODEL`, updated from deprecated `gemini-2.5-flash`; optional `GEMINI_API_KEY` so local dev/CI/Render still boot without a key; `/api/assistant/chat` returns `503 Service Unavailable` when unconfigured, `502 Bad Gateway` on upstream provider errors). `AssistantService` depends only on the `LLM_PROVIDER` DI token (`LlmProvider` interface) rather than the Gemini SDK directly, enabling clean provider swaps and deterministic fakes in unit/e2e tests. `GeminiLlmProvider` preserves raw model `Content` parts (including Gemini thought signatures) across tool-use turns.
- **Server-scoped, read-only Tool Registry (`AssistantToolsService`)**: Exposes 6 read-only tools (`get_monthly_summary`, `get_category_expenses`, `get_budget_status`, `get_loans_and_emis`, `get_accounts_and_net_worth`, `get_recent_transactions`) that delegate exclusively to existing domain services (never injecting `DB` or running Drizzle queries). `userId` is always injected server-side from `@CurrentUser('id')` and never appears in any tool schema. All monetary values returned to the LLM are explicitly paired with their currency code (e.g. `"1500.00 INR"`) so the model never confuses units or sums across currencies.
- **Loop guardrails & endpoints (`/api/assistant`, guarded by `SessionAuthGuard`)**: `GET /status` returns `{ configured, provider, model }`; `POST /chat` (`200 OK`, validated via `ZodValidationPipe(chatRequestSchema)`) runs a bounded tool-use loop (`MAX_TOOL_ROUNDS = 5`), enforces read-only + strict grounding + non-advisory rules in the system prompt, and returns `{ reply, toolsUsed, model }`.

## Auth & sessions (2026-12-06)

- **Endpoints** (`/api/auth`): `POST /register` (`201`, creates `user_identities` + `credentials` `user_auth_accounts` + `sessions` atomically in `db.transaction`, `409` on duplicate normalized email), `POST /login` (`200`, generic `401` for unknown email/wrong password/inactive user to prevent enumeration), `POST /logout` (`204 No Content`, idempotent — revokes session if cookie is valid and clears cookie), `GET /me` (`200`, guarded by `SessionAuthGuard`, returns sanitized user).
- **Token format**: Since `sessions` uses UUIDv7 `id` without a separate `token_hash` column, the HTTP-only cookie holds `<sessionId>.<hmac-sha256>` (signed with `SESSION_SECRET`, verified via `crypto.timingSafeEqual`). Prevents UUIDv7 timestamp prediction/tampering and stops read-only DB leaks from directly yielding valid cookies; if per-session token rotation is needed later, add a `token_hash` column via migration.
- **Session lifecycle**: Enforces both absolute expiration (`expiresAt`) and sliding inactivity timeout (`lastActivityAt + inactivityTimeoutMinutes`), updating `lastActivityAt` on valid requests. On logout, user deactivation, or expiry, sessions are **soft-revoked** by setting `sessions.revoked_at` (migration `0005_add_session_revoked_at`), and active lookups filter `revoked_at IS NULL`. Keep `sessions` lean with a future periodic purge of old revoked/expired rows, and write permanent login/logout/revocation history to a separate `audit_logs` table when audit visibility is needed.
- **Cookie flags**: `httpOnly: true`, `sameSite: 'lax'`, `secure: isProduction`, `path: '/'`, `maxAge` matching `SESSION_ABSOLUTE_EXPIRY_MINUTES` (`SESSION_SECRET` required in production; optional dev/test defaults).
- **Password hashing**: `argon2` (`argon2id` default); `passwordHash` is never returned in API responses.
- **Guard & CLS**: `SessionAuthGuard` validates cookie, attaches `AuthenticatedUser` (`UserId`, `SessionId`) to `request.user` and global `nestjs-cls` (`ClsModule`), and calls `updateContext({ userId, contextType: 'authenticated' })` from `@fin-folio/o11y/node`; `@CurrentUser()` reads from CLS (with `request.user` fallback).

## Backend conventions

- One NestJS module per domain feature; controllers = HTTP, services = business logic, repositories = DB queries (`@Inject(DB) db: Db`).
- **Repository pattern (2026-12-06)**: Services must **never** run Drizzle queries or inject `DB` directly. All SQL/Drizzle queries live in `*.repository.ts` classes, which accept an optional `executor: DbExecutor = this.db` (`Db | DbTransaction` in `apps/core/src/common/db.types.ts`) and expose `transaction(fn)` so services compose atomic multi-query workflows while staying trivial to unit-test.
- Config validated with Zod at startup (`apps/core/src/config/env.schema.ts`).
- Unit tests in `__tests__/*.spec.ts` beside source; e2e in `tests/`.
- **App bootstrap (2026-12-05)**: Shared `configureApp(app)` in `apps/core/src/app.setup.ts` (used by `main.ts` and e2e tests) configures `NestPinoLogger` (re-exported from `@fin-folio/o11y/nestjs`), `cookie-parser`, CORS with `credentials: true` (`CORS_ORIGIN` comma-separated env var), global `/api` prefix excluding `/health`, and shutdown hooks.
- **DB wiring & validation (2026-12-05)**: `DbModule.forRootAsync` reads `database.url` from `ConfigService` so `.env.local` is loaded and Zod-validated first. Request payloads use `ZodValidationPipe` (`apps/core/src/common/pipes/zod-validation.pipe.ts`).

## Frontend (`apps/web-app`) (2026-12-07)

- **Stack**: React 19 + Vite 8 (`@vitejs/plugin-react-swc`) + Tailwind CSS v4 (`@tailwindcss/vite`) + `shadcn/ui` (Radix UI primitives + `cva` + `cn()`) + `react-router` (declarative `BrowserRouter`/`Routes` with nested `<Outlet />` layout) + `@tanstack/react-query` (server state) + `lucide-react` (icons) + `recharts` (charts). Path alias `@/*` maps to `./src/*`.
- **UI library (`shadcn/ui` + Radix UI, 2026-12-07)**: Use copy-owned `shadcn/ui` components in `apps/web-app/src/components/ui/` backed by headless Radix UI primitives (`@radix-ui/react-dialog`, `@radix-ui/react-slot`, `@radix-ui/react-separator`) and Tailwind CSS v4 `@theme inline` tokens (`components.json`, `tw-animate-css`). Keep server state in TanStack Query + `apiFetch` (no Redux or Axios).
- **Mobile-First Responsive UI rule (2026-12-07)**: All views and components are built mobile-first from 360px viewports upward (`base` → `sm:` → `md:` → `lg:`) with zero horizontal scroll, touch-friendly tap targets, `Sheet` slide-over drawers for navigation and the AI Assistant on `< lg` viewports (docked sidebar on `lg+`), and stacked card layouts for dense financial tables on mobile.
- **Same-origin Vite dev proxy for `HttpOnly` cookies**: `vite.config.ts` proxies both `/api` and `/health` to `process.env.VITE_API_TARGET ?? 'http://localhost:3000'` (`apps/core`) with `changeOrigin: true`. Because the browser talks only to `http://localhost:5173/api/*` (same origin), `Set-Cookie` for `fin_folio_sid` (`HttpOnly`, `SameSite=Lax`) works seamlessly without cross-origin cookie friction or CORS preflight overhead in local dev.
- **Typed `apiFetch<T>` wrapper (`src/lib/api-client.ts`)**: All frontend requests go through `apiFetch`, which unconditionally sends `credentials: 'include'`, auto-serializes JSON bodies, returns `undefined` on `204 No Content`, and converts NestJS `{ statusCode, message, error }` error bodies into a typed `ApiError`. `queryClient` (`src/lib/query-client.ts`) uses `staleTime: 30_000` and skips retries on `401`/`403`/`404` `ApiError` responses.

## Tooling

- Run local binaries (`./node_modules/.bin/...`) if `pnpm` can't resolve via network (corepack fetch fails offline/sandboxed).
- Local folder is `finance-folio`; GitHub repo is `gringotts`. Package scope stays `@fin-folio/*`.
- **Drizzle query operators (2026-12-06)**: `@fin-folio/db` re-exports query helpers (`eq`, `and`, `inArray`, `sql`, etc.) so consumers like `apps/core` share the exact same `drizzle-orm` types/runtime instance as `Db` and schemas.
