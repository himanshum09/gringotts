# Fin-Folio — Progress

> Living state of the project. **Read this first in every new session.** Keep it short (≤ ~120 lines).
> Update it whenever you finish a change. Domain/architecture reasoning goes in [DECISIONS.md](./DECISIONS.md).

_Last updated: 2026-12-05_

## Status by workspace

| Workspace                  | Status       | Notes                                                                                                                       |
| -------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `packages/db`              | Ready        | Identity + finance schemas, migrations 0000–0004, system-category seed, `DbModule` (`forRoot`/`forRootAsync`), branded IDs  |
| `packages/o11y`            | Ready        | Pino logger (`NestPinoLogger`), request-id middleware, global exception filter, `LoggerFactory`                             |
| `apps/core`                | Bootstrapped | Config (Zod), `DbModule.forRootAsync`, `O11yModule`, `cookie-parser`, CORS, `/api` prefix, `ZodValidationPipe`, e2e passing |
| `apps/web-app`             | Placeholder  | React 19 + Vite 7 rendering `<h1>`. No router/API client/UI                                                                 |
| `eslint-config`/`tsconfig` | Ready        | Shared presets                                                                                                              |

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
- [x] Backend bootstrap in `apps/core`: `cookie-parser`, CORS w/ credentials, Pino `useLogger` (`NestPinoLogger`), shutdown hooks, `/api` prefix (excl. `/health`), `ZodValidationPipe`, `DbModule.forRootAsync`, e2e fixed

### Next up (in order)

1. [ ] Start local Postgres (`pnpm run infra:start`) and run `pnpm db:migrate && pnpm db:seed` to apply migration 0004 locally
2. [ ] `AuthModule`: register / login / logout / me, session cookie, `SessionAuthGuard`, `@CurrentUser()`
3. [ ] `AccountsModule` (CRUD, archive via `isActive`, balance summary)
4. [ ] `CategoriesModule` (system + user tree, protect `isSystem` rows)
5. [ ] `TransactionsModule` (filters/pagination, CRUD + transfers, atomic balance updates)
6. [ ] Frontend foundation (router, React Query, fetch wrapper, Vite proxy) → auth → dashboard → ledger → categories
7. [ ] LLM feature (Tool-Use Finance Copilot or RAG)

### Known gaps / cleanup

- `packages/o11y` has no unit tests yet; `apps/core` unit tests currently cover health controller + `ZodValidationPipe`

## Change log (newest first)

- 2026-12-05 — Fixed missing `import type {` in `packages/db/src/nestjs/db.module.ts`; updated `SETUP.md` for OrbStack + Postgres.app port-5432 conflict; added living interview/revision notes in `docs/learn/` + continuity rule in `AGENTS.md`
- 2026-12-05 — Bootstrapped `apps/core` (`app.setup.ts`, `cookie-parser`, CORS, `/api` prefix excl. `/health`, `NestPinoLogger`, `ZodValidationPipe`, `DbModule.forRootAsync`, e2e Jest config + `app.close()`); removed stale `apps/core/SETUP_DB.md`
- 2026-12-04 — Added `docs/PROGRESS.md`, `docs/DECISIONS.md`, session-continuity rule in `AGENTS.md`
- 2026-12-04 — Migration 0004: `chk_transaction_categories_system_ownership`, `transactions.transfer_transaction_id` (self-FK, unique partial index, not-self CHECK), `transferCounterpart` relation
- 2026-12-04 — System categories seed + `db:seed` script; `pnpm setup` seeds defaults
- Earlier — Transactions/categories schema (0003), financial accounts (0002), auth accounts (0001), identity (0000); Postgres host port set to 5432
