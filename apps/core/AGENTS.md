# `apps/core` — NestJS Backend API

## Overview

The NestJS backend application for Fin-Folio. Provides the REST API layer, wired to Postgres via
`@fin-folio/db` and structured logging via `@fin-folio/o11y`.

## Structure

```
apps/core/
├── src/
│   ├── main.ts              # Bootstrap — creates NestJS app, sets port
│   ├── app.setup.ts         # Shared configureApp() (Pino, cookie-parser, CORS, /api prefix)
│   ├── app.module.ts        # Root module — registers Config, Cls, Db, O11y, feature modules
│   ├── app.controller.ts    # Root controller (health check)
│   ├── app.service.ts       # Root service
│   ├── auth/                # AuthModule (register/login/logout/me, SessionAuthGuard, @CurrentUser)
│   ├── accounts/            # AccountsModule (CRUD, archive, multi-currency Net Worth summary)
│   ├── categories/          # CategoriesModule (system + user tree/flat categories)
│   ├── transactions/        # TransactionsModule (income/expense CRUD, transfers, monthly summary)
│   ├── budgets/             # BudgetsModule (monthly & custom event/multi-month budgets w/ subcategory roll-up)
│   ├── loans/               # LoansModule (loan_details 1:1 extension, EMI summary)
│   ├── assistant/           # AssistantModule (Google Gemini read-only Tool Use: /api/assistant/*)
│   ├── common/              # Shared pipes (ZodValidationPipe), DB types, money utils
│   └── config/
│       ├── configuration.ts # NestJS ConfigModule loader — parses + validates env
│       └── env.schema.ts    # Zod schema validating all required env variables
├── tests/                   # E2E tests
│   ├── app.e2e-spec.ts
│   └── auth.e2e-spec.ts
└── .env.example             # Env template — copied to .env.local by `pnpm run setup`
```

## Global Modules registered in `AppModule`

| Module         | Source                   | What it provides                                              |
| -------------- | ------------------------ | ------------------------------------------------------------- |
| `ConfigModule` | `@nestjs/config`         | Typed config via `ConfigService`, loads `.env.local` / `.env` |
| `ClsModule`    | `nestjs-cls`             | Global per-request `AsyncLocalStorage` (`ClsService`)         |
| `DbModule`     | `@fin-folio/db/nestjs`   | Global Drizzle DB client — inject with `@Inject(DB)`          |
| `O11yModule`   | `@fin-folio/o11y/nestjs` | Structured Pino logging, request IDs, exception filter        |

## Environment Variables

All variables are validated at startup by `src/config/env.schema.ts` (Zod). The app will refuse
to start if any required variable is missing or invalid.

| Variable                             | Required  | Default                 | Description                                         |
| ------------------------------------ | --------- | ----------------------- | --------------------------------------------------- |
| `NODE_ENV`                           | yes       | —                       | `development` \| `test` \| `production`             |
| `PORT`                               | no        | `3000`                  | HTTP port                                           |
| `DATABASE_URL`                       | yes       | —                       | PostgreSQL connection string                        |
| `LOG_LEVEL`                          | no        | `info`                  | `debug` \| `info` \| `warn` \| `error`              |
| `CORS_ORIGIN`                        | no        | `http://localhost:5173` | Comma-separated CORS allowlist                      |
| `SESSION_COOKIE_NAME`                | no        | `fin_folio_sid`         | HTTP-only session cookie name                       |
| `SESSION_SECRET`                     | prod only | dev fallback            | HMAC secret (min 32 chars; required in production)  |
| `SESSION_ABSOLUTE_EXPIRY_MINUTES`    | no        | `10080` (7 days)        | Max session lifetime regardless of activity         |
| `SESSION_INACTIVITY_TIMEOUT_MINUTES` | no        | `1440` (24 hours)       | Idle timeout window before session expires          |
| `GEMINI_API_KEY`                     | no        | —                       | Google Gemini API key (chat returns `503` if unset) |
| `GEMINI_MODEL`                       | no        | `gemini-3.5-flash-lite` | Gemini model name used by `GeminiLlmProvider`       |

Local development values live in `apps/core/.env.local` (gitignored, created by `pnpm run setup`):

```env
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://finfolio:finfolio@localhost:5432/finfolio
LOG_LEVEL=debug
```

## Key Patterns

- **Modules**: One module per domain feature. Register in the feature module's `@Module()`.
- **Controllers** (`*.controller.ts`): HTTP concerns only — request parsing, cookies, status codes, response shaping.
- **Services** (`*.service.ts`): Business logic and transaction orchestration. Annotated `@Injectable()`, injected via constructor. **Never run Drizzle queries or inject `DB` directly in services** — always delegate data access to a repository.
- **Repositories** (`*.repository.ts`): Own all Drizzle queries (`select`/`insert`/`update`/`delete`) and inject `constructor(@Inject(DB) private readonly db: Db)`. Expose `transaction(fn)` and accept optional `executor: DbExecutor = this.db` (from `src/common/db.types.ts`) so services can compose atomic multi-step transactions.
- **Auth protection**: Import `AuthModule`, apply `@UseGuards(SessionAuthGuard)` on controllers/routes, and read the authenticated user with `@CurrentUser()` (or inject `ClsService<AuthClsStore>`).
- **Logging**: Inject `LoggerFactory` from `@fin-folio/o11y/nestjs`, call `.create(ClassName.name)` in the constructor.

## Adding a Feature Module

```bash
# Example: adding an "accounts" module
mkdir -p src/accounts
```

```ts
// src/accounts/accounts.module.ts
import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller';
import { AccountsRepository } from './accounts.repository';
import { AccountsService } from './accounts.service';

@Module({
  controllers: [AccountsController],
  providers: [AccountsRepository, AccountsService],
})
export class AccountsModule {}
```

```ts
// src/accounts/accounts.repository.ts
import { Injectable, Inject } from '@nestjs/common';
import type { Db } from '@fin-folio/db';
import { financialAccount } from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import type { DbExecutor } from '../common/db.types';

@Injectable()
export class AccountsRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  findAll(executor: DbExecutor = this.db) {
    return executor.select().from(financialAccount);
  }
}
```

Then add `AccountsModule` to the `imports` array in `app.module.ts`.

## Testing

- **Unit tests**: `src/**/__tests__/*.spec.ts` — run with `pnpm test`
- **E2E tests**: `tests/*.e2e-spec.ts` — run with `pnpm test:e2e`
- **Coverage**: `pnpm test:cov`

## Commands

```bash
pnpm run dev           # Watch mode (nest start --watch)
pnpm run start:debug   # Debug + watch mode
pnpm run build         # Production build → dist/
pnpm run start:prod    # Run production build
pnpm run test          # Unit tests
pnpm run test:e2e      # E2E tests (requires running Postgres)
pnpm run test:cov      # Coverage report
pnpm run typecheck     # Type-check without emitting
```
