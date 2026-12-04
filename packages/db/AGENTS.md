# `@fin-folio/db`

## What this package is

The `@fin-folio/db` package is the **single source of truth for all database concerns** in `fin-folio`.

It owns:

- **Drizzle ORM schemas** — TypeScript definitions of every table, organised by domain
- **Drizzle Kit config** — CLI config for generating and running migrations directly from `src/schemas/`
- **DB client factory** — `createDb()` creates the typed Drizzle client + `pg.Pool`
- **NestJS `DbModule`** — global NestJS module providing the DB client via DI (`@fin-folio/db/nestjs`)
- **Branded ID types** — type-safe wrappers around raw `string` entity IDs

Consumers (`apps/core`, future services) import from this package. They never define schemas or create pools themselves.

---

## Package structure

```
packages/db/
├── .env.example             # Env template — copied to .env by `pnpm setup`
├── drizzle.config.ts        # Drizzle Kit CLI config (reads ./src/schemas/index.ts directly)
├── drizzle/                 # Generated migration SQL files + snapshots (git-tracked)
├── eslint.config.mjs        # ESLint 9 flat config (extends @fin-folio/eslint-config/node)
├── tsup.config.ts           # Dual CJS/ESM + .d.ts bundler config (tsup)
├── tsconfig.json            # TypeScript config for IDE & `tsc --noEmit`
├── tsconfig.build.json      # Legacy tsc build config (superseded by tsup)
└── src/
    ├── index.ts             # Main entry point — re-exports client, schemas, and branded types
    ├── client.ts            # createDb() factory — Drizzle client + pg.Pool
    ├── types.ts             # Branded ID types (UserId, FinancialAccountId, TransactionId, etc.)
    ├── utils/
    │   ├── uuidv7.ts        # UUIDv7 generator used as $defaultFn in schemas
    │   └── generate-unique-string.ts
    ├── nestjs/              # NestJS integration (exported via ./nestjs subpath)
    │   ├── db.module.ts     # DbModule — global NestJS module
    │   ├── tokens.ts        # DB and DB_POOL injection tokens
    │   └── index.ts         # Barrel: DbModule, DB, DB_POOL, DbModuleConfig
    ├── seed/                # Idempotent system data seeders
    │   ├── system-categories.ts # Default system transaction_categories tree + seeder
    │   ├── cli.ts           # Standalone CLI entry point for `pnpm db:seed`
    │   └── index.ts         # Barrel re-exported from main entry point
    └── schemas/
        ├── index.ts         # Re-exports all domain schemas + relations
        ├── identity/        # Auth & session domain
        │   ├── enums.ts
        │   ├── user-identity.ts
        │   ├── user-auth-account.ts
        │   ├── session.ts
        │   ├── relations.ts
        │   └── index.ts
        └── finance/         # Accounts, categories & transactions domain
            ├── enums.ts
            ├── financial-account.ts
            ├── transaction-category.ts
            ├── transaction.ts
            ├── relations.ts
            └── index.ts
```

---

## Schema organisation

Schemas are organised into domain subdirectories under `src/schemas/`. Each domain has:

| File           | Purpose                                      |
| -------------- | -------------------------------------------- |
| `enums.ts`     | PostgreSQL `pgEnum()` definitions (optional) |
| `<entity>.ts`  | Table definition + inferred TypeScript types |
| `relations.ts` | Drizzle `relations()` for this domain        |
| `index.ts`     | Barrel — re-exports enums, tables, relations |

### Current domains

| Domain      | Tables                                                         |
| ----------- | -------------------------------------------------------------- |
| `identity/` | `user_identities`, `user_auth_accounts`, `sessions`            |
| `finance/`  | `financial_accounts`, `transaction_categories`, `transactions` |

### Adding a new domain

1. Create `src/schemas/<domain>/` directory
2. Add table files, `enums.ts` (if needed), `relations.ts`, and `index.ts` (use extensionless relative imports so both `tsup` and `drizzle-kit` resolve TypeScript sources directly)
3. Re-export from `src/schemas/index.ts`
4. Add corresponding branded ID types in `src/types.ts`

Example — adding a `budgets` domain:

```ts
// src/schemas/budgets/budget.ts
import { index, numeric, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { uuidv7 } from '../../utils/uuidv7';
import { userIdentity } from '../identity/user-identity';

export const budget = pgTable(
  'budgets',
  {
    id: uuid('id')
      .primaryKey()
      .$defaultFn(() => uuidv7()),
    userIdentityId: uuid('user_identity_id')
      .references(() => userIdentity.id, { onDelete: 'cascade', onUpdate: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    limitAmount: numeric('limit_amount', { precision: 18, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  table => [index('idx_budgets_user_identity_id').on(table.userIdentityId)],
);

export type Budget = typeof budget.$inferSelect;
export type NewBudget = typeof budget.$inferInsert;
```

```ts
// src/schemas/budgets/relations.ts
import { relations } from 'drizzle-orm';
import { userIdentity } from '../identity/user-identity';
import { budget } from './budget';

export const budgetRelations = relations(budget, ({ one }) => ({
  userIdentity: one(userIdentity, {
    fields: [budget.userIdentityId],
    references: [userIdentity.id],
  }),
}));
```

```ts
// src/schemas/budgets/index.ts
export * from './budget';
export * from './relations';
```

```ts
// src/schemas/index.ts — add the new domain
export * from './budgets/index';
export * from './finance/index';
export * from './identity/index';
```

### Schema design rules

- All primary keys: `uuid` using `uuidv7()` as `$defaultFn`
- All timestamps: `withTimezone: true` (use `.$onUpdate(() => new Date())` on `updatedAt`)
- Column names: `snake_case` in DB, `camelCase` in TypeScript
- Internal imports: extensionless relative paths (no `.js` suffix)
- FK references: always specify `onDelete` and `onUpdate` actions explicitly
  - Ownership FK (child owned by parent): `{ onDelete: 'cascade', onUpdate: 'cascade' }`
  - Optional/soft reference: `{ onDelete: 'set null', onUpdate: 'cascade' }`
- Indexes: add `index()` on every FK column and frequently-filtered columns
- Use `uniqueIndex('constraint_name').on(table.col)` for named unique constraints (with `.where(sql`...`)` when partial uniqueness is needed)

---

## NestJS integration (`./nestjs` subpath)

`DbModule` creates a single `pg.Pool` and wraps it in a typed Drizzle client, registered globally.
Register **once** in `AppModule`:

```ts
// apps/core/src/app.module.ts
import { DbModule } from '@fin-folio/db/nestjs';

@Module({
  imports: [
    DbModule.forRoot({
      databaseUrl: process.env.DATABASE_URL!,
    }),
  ],
})
export class AppModule {}
```

Inject in any service:

```ts
import { Inject, Injectable } from '@nestjs/common';
import type { Db } from '@fin-folio/db';
import { userIdentity } from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';

@Injectable()
export class UsersService {
  constructor(@Inject(DB) private readonly db: Db) {}

  findAll() {
    return this.db.select().from(userIdentity);
  }
}
```

`DbModule` gracefully closes the `pg.Pool` via `onModuleDestroy` when the app shuts down —
no manual cleanup needed.

---

## DB client (without NestJS)

For scripts, seeds, or tests that run outside NestJS:

```ts
import { createDb } from '@fin-folio/db';

const { db, pool } = createDb(process.env.DATABASE_URL!);

// Use db for queries...

// Close the pool when done
await pool.end();
```

---

## Branded ID types

Prevent passing the wrong ID type at compile time:

- **Identity**: `UserId` (`toUserId`), `UserAuthAccountId` (`toUserAuthAccountId`), `SessionId` (`toSessionId`)
- **Finance**: `FinancialAccountId` (`toFinancialAccountId`), `TransactionCategoryId` (`toTransactionCategoryId`), `TransactionId` (`toTransactionId`)

```ts
import { toUserId, type UserId } from '@fin-folio/db';

function findUser(id: UserId) { ... }

findUser(toUserId(rawString));  // ✅
findUser(rawString);            // ❌ TypeScript error
```

Use `to*` converters only at system boundaries — HTTP request params, external API responses, DB rows read without Drizzle typing.

---

## Migration workflow

> `drizzle.config.ts` points directly at `./src/schemas/index.ts`, so `db:generate` and `db:migrate`
> read TypeScript schema definitions directly without requiring a `tsup` build first.

### Generating a migration

Always pass a descriptive name to give the migration a meaningful filename instead of the random default:

```bash
pnpm run db:generate <name>
```

**Examples:**

```bash
pnpm run db:generate create_budgets_table
pnpm run db:generate add_avatar_url_to_users
pnpm run db:generate add_idx_sessions_expires_at
pnpm run db:generate drop_legacy_tokens_table
```

**Naming convention:** lowercase with underscores, verb first:

| Verb      | Use                              |
| --------- | -------------------------------- |
| `create_` | New table                        |
| `add_`    | New column, index, or constraint |
| `drop_`   | Remove table, column, or index   |
| `rename_` | Rename table or column           |
| `alter_`  | Change column type or default    |

### Applying migrations

```bash
# Apply pending migrations to local DB:
pnpm run db:migrate                          # from monorepo root
pnpm --filter @fin-folio/db run db:migrate   # equivalent, from anywhere

# Seed default system categories (idempotent):
pnpm run db:seed                             # from monorepo root
pnpm --filter @fin-folio/db run db:seed      # equivalent, from anywhere

# Inspect DB visually:
pnpm --filter @fin-folio/db run db:studio

# Push schema directly (dev only — skips migration file generation):
pnpm --filter @fin-folio/db run db:push
```

`DATABASE_URL` is read from `packages/db/.env` (created by `pnpm setup` or `pnpm env:copy` from `.env.example`).

### What to commit

Always commit these files alongside every schema change:

```
packages/db/drizzle/0004_your_migration_name.sql   ← the SQL itself
packages/db/drizzle/meta/0004_snapshot.json        ← drizzle-kit's state snapshot
packages/db/drizzle/meta/_journal.json             ← migration history index
```

> [!CAUTION]
> Never modify or delete an already-applied migration file. Drizzle tracks applied migrations
> by filename in the `__drizzle_migrations` table. Renaming or deleting a file after it has
> been applied will cause drizzle to re-apply it or error on the next run.

---

## Build

`@fin-folio/db` is bundled with `tsup` (`tsup.config.ts`) into dual CJS/ESM outputs (`dist/*.js`, `dist/*.mjs`) and declaration files (`dist/*.d.ts`) for both `.` and `./nestjs` entry points:

```bash
pnpm --filter @fin-folio/db build      # bundle src/ → dist/ (CJS + ESM + .d.ts)
pnpm --filter @fin-folio/db dev        # watch mode (tsup --watch)
pnpm --filter @fin-folio/db typecheck  # type-check without emitting (tsc --noEmit)
```

The build must be run before `apps/core` can import `@fin-folio/db` or `@fin-folio/db/nestjs` —
consumers resolve from compiled `dist/` exports. Run `pnpm build` from the root to build all
packages in the correct dependency order.
