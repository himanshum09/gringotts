# Fin-Folio — Progress

> Living state of the project. **Read this first in every new session.** Keep it short (≤ ~120 lines).
> Update it whenever you finish a change. Domain/architecture reasoning goes in [DECISIONS.md](./DECISIONS.md).

_Last updated: 2026-12-08_

## Status by workspace

| Workspace                  | Status      | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db`              | Ready       | Identity + finance schemas (incl. `budgets`, `loan_details`), migrations 0000–0007 (applied locally), system-category seed, `DbModule`, Drizzle operator re-exports                                                                                                                                                                                                                                                                       |
| `packages/o11y`            | Ready       | Pino logger (`NestPinoLogger`), request-id middleware, global exception filter, `LoggerFactory`                                                                                                                                                                                                                                                                                                                                           |
| `apps/core`                | Ready (MVP) | Config (Zod), `DbModule.forRootAsync`, `O11yModule`, `ClsModule`, `AuthModule`, `AccountsModule`, `CategoriesModule`, `TransactionsModule`, `BudgetsModule`, `LoansModule`, unit + e2e passing                                                                                                                                                                                                                                            |
| `apps/web-app`             | In Progress | React 19 + Vite 8 + Tailwind v4 + `shadcn/ui` (`Button`, `Badge`, `Card`, `Dialog`, `DropdownMenu`, `Input`, `Label`, `Select`, `Separator`, `Sheet`), mobile-first `AppShell` w/ user menu & sign-out, cookie-based auth (`/login`, `/register`, `ProtectedRoute`/`PublicOnlyRoute`), Accounts & multi-currency Net Worth (`/accounts`), Categories tree & CRUD (`/categories`), `react-router`, TanStack Query, `apiFetch` + Vite proxy |
| `eslint-config`/`tsconfig` | Ready       | Shared presets                                                                                                                                                                                                                                                                                                                                                                                                                            |

## Database (`packages/db`)

- Tables: `user_identities`, `user_auth_accounts`, `sessions`, `financial_accounts`, `transaction_categories`, `transactions`, `budgets`, `loan_details`
- Migrations: `0000` identity → `0001` auth accounts → `0002` financial accounts → `0003` transactions + categories → `0004` category ownership CHECK + transfer pairing → `0005` `sessions.revoked_at` → `0006` `budgets` → `0007` `loan_details` (applied locally)
- Seed: `pnpm db:seed` (idempotent, 56 system categories) — `src/seed/system-categories.ts`, tests in `src/seed/__tests__/`

## Milestones

### Done

- [x] Monorepo scaffold (pnpm, Turborepo, ESLint/Prettier, Husky)
- [x] Observability package
- [x] DB schemas: identity + finance, migrations 0000–0004 applied & seeded locally
- [x] Local setup script (`pnpm setup`), Docker Postgres on 5432
- [x] System categories seed (idempotent)
- [x] Backend bootstrap in `apps/core`: `cookie-parser`, CORS w/ credentials, Pino `useLogger` (`NestPinoLogger`), shutdown hooks, `/api` prefix (excl. `/health`), `ZodValidationPipe`, `DbModule.forRootAsync`
- [x] `AuthModule`: `POST /api/auth/register`, `login`, `logout`, `GET /api/auth/me`, HTTP-only signed session cookies, `SessionAuthGuard`, `nestjs-cls` + `@CurrentUser()`, unit + e2e tests
- [x] `AccountsModule`: CRUD (`GET/POST /api/accounts`, `GET/PATCH/DELETE /api/accounts/:id`), soft-archive via `isActive = false`, multi-currency Assets vs Liabilities / Net Worth summary (`GET /api/accounts/summary`), unit + e2e tests
- [x] `CategoriesModule`: system + user tree/flat listing (`GET /api/categories`), user category CRUD, `403` protection for `isSystem` rows, multi-hop parent cycle detection, unit + e2e tests
- [x] `TransactionsModule`: income/expense CRUD, filtered/paginated history, paired own-account transfers (`POST /api/transactions/transfers`), atomic balance updates, monthly income/expense/savings & category-wise summary (`GET /api/transactions/summary/monthly`), unit + e2e tests
- [x] `BudgetsModule`: `budgets` table + migration `0006_add_budgets`, CRUD, real-time spent-vs-remaining progress with parent→subcategory roll-up, multi-currency summary (`GET /api/budgets/summary`), unit + e2e tests
- [x] `LoansModule`: `loan_details` table + migration `0007_add_loan_details` (1:1 extension of `financial_accounts`), CRUD, `BigInt` repayment progress (`outstandingBalance`, `paidPrincipal`, `repaymentProgressPct`), multi-currency summary & `upcomingDues` (`GET /api/loans/summary`), unit + e2e tests
- [x] **FE-0 (Frontend Foundation & Setup)**: Upgraded `apps/web-app` to Vite 8, installed Tailwind CSS v4, `shadcn/ui` (Radix UI primitives + `tw-animate-css` + `cn()`), `react-router`, `@tanstack/react-query`, `lucide-react`, `recharts`; configured `/api` & `/health` proxy to `localhost:3000`, `@/*` alias, dark-theme `@theme inline` tokens, typed `apiFetch` (`credentials: 'include'`, `ApiError`), `QueryClient`, mobile-first responsive `AppShell` (mobile `Sheet` drawers for nav & AI panel, desktop inline nav & collapsible AI sidebar, live `/health` status badge), and route placeholder pages
- [x] **FE-1 (Auth Views & Protected Routes)**: Added `shadcn/ui` `Input`, `Label`, and `DropdownMenu` primitives (`@radix-ui/react-label`, `@radix-ui/react-dropdown-menu`), `features/auth/` (`auth.types.ts`, `auth.api.ts`, `useAuth.ts`, `ProtectedRoute`, `PublicOnlyRoute`, `AuthLoadingScreen`), mobile-first `/login` & `/register` pages with inline validation + `ApiError` banners, desktop user account `DropdownMenu` + mobile `Sheet` user info & **Sign out** (`queryClient.clear()`) in `AppShell`
- [x] **FE-2 (Accounts & Net Worth)**: Added `shadcn/ui` `Dialog` and `Select` primitives (`@radix-ui/react-select`), shared `formatCurrency()` (`src/lib/format.ts`), `features/accounts/` (`accounts.types.ts`, `accounts.api.ts`, `useAccounts.ts`, `NetWorthSummary`, `AccountCard`, `AccountFormDialog`, `ArchiveAccountDialog`), and mobile-first `AccountsPage` with multi-currency Assets/Liabilities/Net Worth KPI cards, Assets vs Liabilities grouping, create/edit/archive/restore flows, and Show archived toggle
- [x] **FE-3 (Categories Management)**: Built `features/categories/` (`categories.types.ts`, `categories.api.ts`, `useCategories.ts`, `category.utils.ts`, reusable `CategorySelect`, recursive `CategoryTreeItem`, keyed `CategoryFormDialog` with `collectDescendantIds` cycle prevention, `DeleteCategoryDialog`), mobile-first `CategoriesPage` (`/categories`) with summary stats, `All`/`System`/`Custom` scope filter, live search pruning, and Expand/Collapse all, and added `Categories` to `AppShell` nav

### Next up — MVP 1.0 Roadmap (in order)

1. [ ] **FE-4 — Spending & Transactions (`apps/web-app`)**: Filtered/paginated transactions history, income/expense CRUD, own-account transfers, and monthly spending summary
2. [ ] **FE-5 through FE-8 (`apps/web-app`)**: Budgeting → Debt (Loans & EMIs) → Dashboard Overview → AI Assistant panel integration
3. [ ] **AI Milestone 1 — Tool Use (Priority 1)**: `AssistantModule` (`POST /api/assistant/chat`) calling user-scoped backend tools (monthly summary, category expenses, budgets, loans/EMIs, net worth)
4. [ ] **AI Milestone 2 — RAG (Priority 2)**: switch Docker Postgres to `pgvector/pgvector:pg17`, add document/chunk vector tables, ingestion + chunking + embeddings + similarity search
5. [ ] **AI Milestone 3 — Combined Assistant (Priority 3)**: unified Tool Use + RAG multi-step assistant with figures, source citations, and guardrails (no unauthorized actions, non-advisory disclaimers)

### Known gaps / future backlog

- **Email Verification (Post-MVP)**: Store `email_verified = false` on signup, send a verification link or 6-digit OTP via Resend / Postmark / AWS SES, and require verification (catches typo emails like `@gmai.com` and proves inbox ownership)
- `packages/o11y` has no unit tests yet; `apps/core` unit tests cover health controller, `ZodValidationPipe`, `AuthService`, `SessionAuthGuard`, `@CurrentUser()`, `AccountsService`, `CategoriesService`, `TransactionsService`, `BudgetsService`, and `LoansService`

## Change log (newest first)

- 2026-12-08 — Completed **FE-3: Categories Management** in `apps/web-app`: built `src/features/categories/` (`categories.types.ts`, `categories.api.ts`, `useCategories.ts` with `categoryKeys.all` invalidation, `category.utils.ts` with `flattenCategoryTree`, `collectDescendantIds`, and `filterCategoryTree`, reusable `CategorySelect.tsx`, recursive `CategoryTreeItem.tsx` with read-only `System` lock badges, `CategoryFormDialog.tsx` using keyed inner form + cycle prevention, `DeleteCategoryDialog.tsx`), created mobile-first `CategoriesPage.tsx` with summary stats, `All`/`System`/`Custom` scope filter, live tree search, and Expand/Collapse all, and wired `/categories` in `App.tsx` and `AppShell.tsx` (`tsc -b`, `eslint`, and `vite build` passing with 0 errors/warnings)

- 2026-12-07 — Completed **FE-2: Accounts & Net Worth** in `apps/web-app`: installed `@radix-ui/react-select`, added `shadcn/ui` `Dialog` and `Select` primitives, added `formatCurrency()` in `src/lib/format.ts`, built `src/features/accounts/` (`accounts.types.ts`, `accounts.api.ts`, `useAccounts.ts` with `accountKeys.all` invalidation, `NetWorthSummary.tsx`, `AccountCard.tsx`, `AccountFormDialog.tsx` matching backend Zod rules & `.strict()` PATCH schema, `ArchiveAccountDialog.tsx`), and replaced `AccountsPage.tsx` with a mobile-first Assets vs Liabilities & multi-currency Net Worth view with Show archived toggle and Restore support (`tsc -b`, `eslint`, and `vite build` passing with 0 errors/warnings)

- 2026-12-07 — Completed **FE-1: Auth Views & Protected Routes** in `apps/web-app`: installed `@radix-ui/react-label` and `@radix-ui/react-dropdown-menu`, added `shadcn/ui` `Input`, `Label`, and `DropdownMenu` primitives, built `src/features/auth/` (`auth.types.ts`, `auth.api.ts`, `useAuth.ts`, `AuthLoadingScreen.tsx`, `ProtectedRoute.tsx`, `PublicOnlyRoute.tsx`), created mobile-first `LoginPage` and `RegisterPage` with inline validation, password visibility toggles, and `ApiError` banners, wired `PublicOnlyRoute`/`ProtectedRoute` in `App.tsx`, and added desktop user `DropdownMenu` + mobile `Sheet` user info & Sign out (`queryClient.clear()`) in `AppShell.tsx` (`tsc -b`, `eslint`, and `vite build` passing with 0 errors/warnings)

- 2026-12-07 — Completed **FE-0: Frontend Foundation & Setup** + **shadcn/ui & Mobile-First Responsive Shell** in `apps/web-app`: upgraded to Vite `8.4.1` + React `19.3.1`, installed Tailwind CSS v4 (`@tailwindcss/vite`), `shadcn/ui` primitives (`Button`, `Badge`, `Card`, `Separator`, `Sheet` on Radix UI + `cva` + `cn()` + `tw-animate-css`), `react-router`, `@tanstack/react-query`, `lucide-react`, and `recharts`; configured `components.json`, Vite `/api` and `/health` proxy (`localhost:3000`), `@/*` path alias, dark-theme `@theme inline` tokens, typed `apiFetch` client (`credentials: 'include'`, `ApiError`), `queryClient`, mobile-first responsive `AppShell` (mobile `Sheet` drawers for nav & AI panel, desktop docked AI sidebar, live `/health` badge), placeholder pages, and permanent Mobile-First Responsive rules (`tsc -b`, `eslint`, and `vite build` passing with 0 errors/warnings)

- 2026-12-07 — Added `loan_details` table + migration `0007_add_loan_details` (applied locally) and implemented `LoansModule` in `apps/core/src/loans/` (Controller → Service → `LoansRepository`, 1:1 extension of `financial_accounts` where `type = 'loan'`, `BigInt` repayment progress, multi-currency `GET /api/loans/summary` with `upcomingDues`, 108 unit tests + 13 e2e tests passing)

- 2026-12-07 — Added `budgets` table + migration `0006_add_budgets` (applied locally) and implemented `BudgetsModule` in `apps/core/src/budgets/` (Controller → Service → `BudgetsRepository`, CRUD, real-time spent-vs-remaining with subcategory roll-up, `on_track`/`warning`/`exceeded` status, `GET /api/budgets/summary`, 92 unit tests + 11 e2e tests passing)

- 2026-12-06 — Implemented `TransactionsModule` in `apps/core/src/transactions/` (Controller → Service → `TransactionsRepository`, shared `common/money.utils.ts`, atomic `AccountsRepository.adjustBalanceByIdAndUser`, paired transfers with 1:1 reciprocity, filtered/paginated history, monthly income/expense/savings & category summary excluding transfers, 78 unit tests + 9 e2e tests passing)

- 2026-12-06 — Implemented `CategoriesModule` in `apps/core/src/categories/` (Controller → Service → `CategoriesRepository`, `?view=tree|flat&scope=all|system|user`, `403` protection on `isSystem` rows, multi-hop parent cycle detection, 57 unit tests + 7 e2e tests passing)

- 2026-12-06 — Implemented `AccountsModule` in `apps/core/src/accounts/` (Controller → Service → `AccountsRepository`, Zod validation, soft-archive on `DELETE`, multi-currency `BigInt` Net Worth summary at `GET /api/accounts/summary`, 37 unit tests + 5 e2e tests passing)

- 2026-12-06 — Aligned `PROGRESS.md` roadmap with MVP 1.0 (added `BudgetsModule`, `LoansModule`, Assets/Liabilities Net Worth summary, monthly analytics, and AI Milestones 1–3: Tool Use → RAG w/ `pgvector` → Combined Assistant)
- 2026-12-06 — Added `sessions.revoked_at` (migration `0005_add_session_revoked_at`, applied locally) for soft-revocation on logout/expiry + future periodic purge & `audit_logs` plan; added beginner-friendly explanation rule to `AGENTS.md`
- 2026-12-06 — Extracted `AuthRepository` (`apps/core/src/auth/auth.repository.ts`) + shared `DbExecutor` (`apps/core/src/common/db.types.ts`) and established project-wide Repository Pattern rule (no DB queries in services)
- 2026-12-06 — Applied DB migrations 0000–0004 & verified seed; implemented `AuthModule` in `apps/core` (`register`/`login`/`logout`/`me`, `argon2`, HMAC-signed HTTP-only session cookie, absolute + inactivity expiry, `SessionAuthGuard`, `ClsModule` + `@CurrentUser()`, unit + e2e tests); re-exported Drizzle operators from `@fin-folio/db`
- 2026-12-05 — Fixed missing `import type {` in `packages/db/src/nestjs/db.module.ts`; updated `SETUP.md` for OrbStack + Postgres.app port-5432 conflict; added living interview/revision notes in `docs/learn/` + continuity rule in `AGENTS.md`
- 2026-12-05 — Bootstrapped `apps/core` (`app.setup.ts`, `cookie-parser`, CORS, `/api` prefix excl. `/health`, `NestPinoLogger`, `ZodValidationPipe`, `DbModule.forRootAsync`, e2e Jest config + `app.close()`); removed stale `apps/core/SETUP_DB.md`
- 2026-12-04 — Added `docs/PROGRESS.md`, `docs/DECISIONS.md`, session-continuity rule in `AGENTS.md`
- 2026-12-04 — Migration 0004: `chk_transaction_categories_system_ownership`, `transactions.transfer_transaction_id` (self-FK, unique partial index, not-self CHECK), `transferCounterpart` relation
- 2026-12-04 — System categories seed + `db:seed` script; `pnpm setup` seeds defaults
- Earlier — Transactions/categories schema (0003), financial accounts (0002), auth accounts (0001), identity (0000); Postgres host port set to 5432
