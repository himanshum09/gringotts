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

### Transfers (2026-12-04)

- A transfer between a user's own accounts = **two transactions** (a `debit` on source, a `credit` on destination) linked by `transfer_transaction_id` (each points to the other; 1:1 via partial unique index; cannot point to itself).
- Both legs must be created, edited, and deleted **together in one DB transaction**. FK is `set null` on delete as a safety net only.
- Income/expense analytics **must exclude** rows where `transfer_transaction_id IS NOT NULL`.
- DB does **not** enforce reciprocity (A→B implies B→A) or same-user/currency; the service layer must.

## Auth & sessions (planned — not implemented)

- Session-based auth with HTTP-only cookie; `sessions` table has absolute expiry + inactivity timeout (`last_activity_at`).
- Password hashing with `argon2`; one `user_auth_accounts` row per provider per user (credentials first; google/github/microsoft reserved in enum).
- Planned: `SessionAuthGuard`, `@CurrentUser()` decorator (using `nestjs-cls`).

## Backend conventions

- One NestJS module per domain feature; controllers = HTTP, services = logic; DB via `@Inject(DB) db: Db`.
- Config validated with Zod at startup (`apps/core/src/config/env.schema.ts`).
- Unit tests in `__tests__/*.spec.ts` beside source; e2e in `tests/`.
- **App bootstrap (2026-12-05)**: Shared `configureApp(app)` in `apps/core/src/app.setup.ts` (used by `main.ts` and e2e tests) configures `NestPinoLogger` (re-exported from `@fin-folio/o11y/nestjs`), `cookie-parser`, CORS with `credentials: true` (`CORS_ORIGIN` comma-separated env var), global `/api` prefix excluding `/health`, and shutdown hooks.
- **DB wiring & validation (2026-12-05)**: `DbModule.forRootAsync` reads `database.url` from `ConfigService` so `.env.local` is loaded and Zod-validated first. Request payloads use `ZodValidationPipe` (`apps/core/src/common/pipes/zod-validation.pipe.ts`).

## Tooling

- Run local binaries (`./node_modules/.bin/...`) if `pnpm` can't resolve via network (corepack fetch fails offline/sandboxed).
- Local folder is `finance-folio`; GitHub repo is `gringotts`. Package scope stays `@fin-folio/*`.
