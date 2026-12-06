# Fin-Folio — Progress

> Living state of the project. **Read this first in every new session.** Keep it short (≤ ~120 lines).
> Update it whenever you finish a change. Domain/architecture reasoning goes in [DECISIONS.md](./DECISIONS.md).

_Last updated: 2026-12-06_

## Status by workspace

| Workspace                  | Status      | Notes                                                                                                                                      |
| -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/db`              | Ready       | Identity + finance schemas, migrations 0000–0005 (applied locally), system-category seed, `DbModule`, Drizzle operator re-exports          |
| `packages/o11y`            | Ready       | Pino logger (`NestPinoLogger`), request-id middleware, global exception filter, `LoggerFactory`                                            |
| `apps/core`                | In progress | Config (Zod), `DbModule.forRootAsync`, `O11yModule`, `ClsModule`, `AuthModule` (register/login/logout/me, `SessionAuthGuard`), e2e passing |
| `apps/web-app`             | Placeholder | React 19 + Vite 7 rendering `<h1>`. No router/API client/UI                                                                                |
| `eslint-config`/`tsconfig` | Ready       | Shared presets                                                                                                                             |

## Database (`packages/db`)

- Tables: `user_identities`, `user_auth_accounts`, `sessions`, `financial_accounts`, `transaction_categories`, `transactions`
- Migrations: `0000` identity → `0001` auth accounts → `0002` financial accounts → `0003` transactions + categories → `0004` category ownership CHECK + transfer pairing → `0005` `sessions.revoked_at` (applied locally)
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

### Next up (in order)

1. [ ] `AccountsModule` (CRUD, archive via `isActive`, balance summary)
2. [ ] `CategoriesModule` (system + user tree, protect `isSystem` rows)
3. [ ] `TransactionsModule` (filters/pagination, CRUD + transfers, atomic balance updates)
4. [ ] Frontend foundation (router, React Query, fetch wrapper, Vite proxy) → auth → dashboard → ledger → categories
5. [ ] LLM feature (Tool-Use Finance Copilot or RAG)

### Known gaps / cleanup

- `packages/o11y` has no unit tests yet; `apps/core` unit tests cover health controller, `ZodValidationPipe`, `AuthService`, `SessionAuthGuard`, and `@CurrentUser()`

## Change log (newest first)

- 2026-12-06 — Added `sessions.revoked_at` (migration `0005_add_session_revoked_at`, applied locally) for soft-revocation on logout/expiry + future periodic purge & `audit_logs` plan; added beginner-friendly explanation rule to `AGENTS.md`
- 2026-12-06 — Extracted `AuthRepository` (`apps/core/src/auth/auth.repository.ts`) + shared `DbExecutor` (`apps/core/src/common/db.types.ts`) and established project-wide Repository Pattern rule (no DB queries in services)
- 2026-12-06 — Applied DB migrations 0000–0004 & verified seed; implemented `AuthModule` in `apps/core` (`register`/`login`/`logout`/`me`, `argon2`, HMAC-signed HTTP-only session cookie, absolute + inactivity expiry, `SessionAuthGuard`, `ClsModule` + `@CurrentUser()`, unit + e2e tests); re-exported Drizzle operators from `@fin-folio/db`
- 2026-12-05 — Fixed missing `import type {` in `packages/db/src/nestjs/db.module.ts`; updated `SETUP.md` for OrbStack + Postgres.app port-5432 conflict; added living interview/revision notes in `docs/learn/` + continuity rule in `AGENTS.md`
- 2026-12-05 — Bootstrapped `apps/core` (`app.setup.ts`, `cookie-parser`, CORS, `/api` prefix excl. `/health`, `NestPinoLogger`, `ZodValidationPipe`, `DbModule.forRootAsync`, e2e Jest config + `app.close()`); removed stale `apps/core/SETUP_DB.md`
- 2026-12-04 — Added `docs/PROGRESS.md`, `docs/DECISIONS.md`, session-continuity rule in `AGENTS.md`
- 2026-12-04 — Migration 0004: `chk_transaction_categories_system_ownership`, `transactions.transfer_transaction_id` (self-FK, unique partial index, not-self CHECK), `transferCounterpart` relation
- 2026-12-04 — System categories seed + `db:seed` script; `pnpm setup` seeds defaults
- Earlier — Transactions/categories schema (0003), financial accounts (0002), auth accounts (0001), identity (0000); Postgres host port set to 5432
