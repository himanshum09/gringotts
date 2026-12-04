# Fin-Folio — Progress

> Living state of the project. **Read this first in every new session.** Keep it short (≤ ~120 lines).
> Update it whenever you finish a change. Domain/architecture reasoning goes in [DECISIONS.md](./DECISIONS.md).

_Last updated: 2026-12-04_

## Status by workspace

| Workspace                  | Status      | Notes                                                                                           |
| -------------------------- | ----------- | ----------------------------------------------------------------------------------------------- |
| `packages/db`              | Ready       | Identity + finance schemas, migrations 0000–0004, system-category seed, `DbModule`, branded IDs |
| `packages/o11y`            | Ready       | Pino logger, request-id middleware, global exception filter, `LoggerFactory`                    |
| `apps/core`                | Scaffolded  | Config (Zod), `DbModule`, `O11yModule`, `GET /health` only. No feature modules yet              |
| `apps/web-app`             | Placeholder | React 19 + Vite 7 rendering `<h1>`. No router/API client/UI                                     |
| `eslint-config`/`tsconfig` | Ready       | Shared presets                                                                                  |

## Database (`packages/db`)

- Tables: `user_identities`, `user_auth_accounts`, `sessions`, `financial_accounts`, `transaction_categories`, `transactions`
- Migrations: `0000` identity → `0001` auth accounts → `0002` financial accounts → `0003` transactions + categories → `0004` category ownership CHECK + transfer pairing
- Seed: `pnpm db:seed` (idempotent) — `src/seed/system-categories.ts`, tests in `src/seed/__tests__/`. Also run by `pnpm setup`
- **Migration 0004 is generated but may not be applied locally yet** — run `pnpm db:migrate`

## Milestones

### Done

- [x] Monorepo scaffold (pnpm, Turborepo, ESLint/Prettier, Husky)
- [x] Observability package
- [x] DB schemas: identity + finance, migrations 0000–0003
- [x] Local setup script (`pnpm setup`), Docker Postgres on 5432
- [x] System categories seed (idempotent)
- [x] Schema hardening: category ownership CHECK, transfer pairing (`transfer_transaction_id`)

### Next up (in order)

1. [ ] Apply + verify migration 0004; commit the seed + schema work
2. [ ] Backend bootstrap in `apps/core`: `cookie-parser`, CORS w/ credentials, Pino `useLogger`, shutdown hooks, `/api` prefix?, Zod validation pipe; `app.close()` in e2e
3. [ ] `AuthModule`: register / login / logout / me, session cookie, `SessionAuthGuard`, `@CurrentUser()`
4. [ ] `AccountsModule` (CRUD, archive via `isActive`, balance summary)
5. [ ] `CategoriesModule` (system + user tree, protect `isSystem` rows)
6. [ ] `TransactionsModule` (filters/pagination, CRUD + transfers, atomic balance updates)
7. [ ] Frontend foundation (router, React Query, fetch wrapper, Vite proxy) → auth → dashboard → ledger → categories

### Known gaps / cleanup

- `apps/core/SETUP_DB.md` is leftover scratch notes (superseded by root `SETUP.md`)
- `DbModule.forRoot` in `app.module.ts` reads `process.env.DATABASE_URL` before `ConfigModule` loads `.env.local` — consider async factory (`forRootAsync`) or load env earlier
- e2e test expects `{ status: 'Ok' }`; verify against `AppService.getHealth()`
- No unit tests yet in `apps/core` beyond health controller

## Change log (newest first)

- 2026-12-04 — Added `docs/PROGRESS.md`, `docs/DECISIONS.md`, session-continuity rule in `AGENTS.md`
- 2026-12-04 — Migration 0004: `chk_transaction_categories_system_ownership`, `transactions.transfer_transaction_id` (self-FK, unique partial index, not-self CHECK), `transferCounterpart` relation
- 2026-12-04 — System categories seed + `db:seed` script; `pnpm setup` seeds defaults
- Earlier — Transactions/categories schema (0003), financial accounts (0002), auth accounts (0001), identity (0000); Postgres host port set to 5432
