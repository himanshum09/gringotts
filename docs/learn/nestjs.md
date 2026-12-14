# NestJS & Backend Architecture — Notes & Interview Prep

> Grounded in Fin-Folio's `apps/core` and workspace NestJS modules (`@fin-folio/db`, `@fin-folio/o11y`).
> _(Note: **NestJS** is our backend framework — different from **Next.js**, which is a full-stack React framework.)_

## 1. Core Building Blocks

- **Module (`@Module`)**: Organizes a cohesive feature (e.g. `AuthModule`, `AccountsModule`). Declares `imports`, `controllers`, `providers`, and `exports`. `@Global()` makes a module's exports available everywhere without re-importing (used for `ConfigModule`, `DbModule`, `O11yModule`).
- **Controller (`@Controller`)**: Handles HTTP routing, request parsing, and response serialization. Should stay thin — no business logic or raw SQL.
- **Provider / Service (`@Injectable`)**: Holds business logic and transaction orchestration. Managed by NestJS's **Dependency Injection (DI)** container (singleton-scoped by default). **Rule in Fin-Folio**: services never run raw Drizzle queries directly.
- **Repository (`*.repository.ts`, `@Injectable`)**: Dedicated data-access layer (e.g. [AuthRepository](../../apps/core/src/auth/auth.repository.ts)) that injects `@Inject(DB) private readonly db: Db` and owns all Drizzle `select`/`insert`/`update`/`delete` calls. Methods accept an optional `executor: DbExecutor = this.db` (`Db | DbTransaction` in [db.types.ts](../../apps/core/src/common/db.types.ts)) so a service can run multiple repository calls inside one atomic `repository.transaction(async tx => ...)` while unit tests mock simple repository methods instead of Drizzle query chains.
- **Custom Injection Tokens**: When injecting non-class values (like a Drizzle `db` instance or Pino logger), register `{ provide: DB, useValue: db }` and inject via `@Inject(DB) private readonly db: Db`.

## 2. Dynamic Modules: `forRoot` vs `forRootAsync`

In Fin-Folio's [db.module.ts](../../packages/db/src/nestjs/db.module.ts) & [app.module.ts](../../apps/core/src/app.module.ts):

- **`forRoot(config)`**: Synchronous — evaluates arguments at module-definition time (when Node imports the file). **Gotcha**: `process.env.DATABASE_URL` wasn't loaded from `.env.local` yet because `ConfigModule.forRoot()` runs later during bootstrap!
- **`forRootAsync({ inject: [ConfigService], useFactory })`**: Defers creation until NestJS resolves dependencies, so `ConfigModule` loads `.env.local` and runs Zod validation **before** `createDb(...)` runs.

## 3. Request Lifecycle (Order of Execution)

Every HTTP request flows through NestJS in this exact order:

1. **Middleware** — Express-level, runs before routing (e.g. `cookie-parser`, `RequestIdMiddleware` setting `X-Request-Id` + `AsyncLocalStorage`, `ClsMiddleware`).
2. **Guards** (`CanActivate`) — AuthN/AuthZ; returns `true`/`false` or throws `401`/`403` (implemented: [SessionAuthGuard](../../apps/core/src/auth/guards/session-auth.guard.ts)).
3. **Interceptors (before)** — Wrap handler execution (logging, caching, response shaping).
4. **Pipes** (`PipeTransform`) — Validate/transform inputs (e.g. our [ZodValidationPipe](../../apps/core/src/common/pipes/zod-validation.pipe.ts) turns invalid payloads into structured `400 Bad Request`).
5. **Controller → Service** — Route handler runs (custom param decorators like `@CurrentUser()` resolve here).
6. **Interceptors (after)** — Post-process response.
7. **Exception Filters** (`ExceptionFilter`) — Catch thrown errors and return consistent JSON (our `GlobalExceptionFilter` in `@fin-folio/o11y`).

## 4. App Bootstrap & Graceful Shutdown

In [app.setup.ts](../../apps/core/src/app.setup.ts):

- **Shared `configureApp(app)`**: Used by both `main.ts` and e2e tests so tests run the exact same middleware, CORS, and `/api` prefix as production.
- **`enableShutdownHooks()`**: Listens for `SIGTERM`/`SIGINT` and invokes `onModuleDestroy()` hooks — e.g. `DbModule` closes the `pg.Pool` (`pool.end()`) and `O11yModule` flushes Pino logs so requests/logs aren't dropped on deploy.
- **CORS with `credentials: true`**: Required when a browser SPA (`localhost:5173`) sends HTTP-only session cookies to the API (`localhost:3000`). With `credentials: true`, `origin` **cannot** be `*` — it must be an explicit allowlist (`CORS_ORIGIN`).

## 5. Auth, Guards, `nestjs-cls` & Custom Decorators

Implemented in `apps/core/src/auth/`:

- **Guards (`CanActivate`)**: [SessionAuthGuard](../../apps/core/src/auth/guards/session-auth.guard.ts) extracts the HTTP-only cookie (`req.cookies`), delegates validation to `AuthService.validateSession()`, populates `request.user`, stores the authenticated user in `nestjs-cls`, and enriches `@fin-folio/o11y` ALS (`updateContext({ userId, contextType: 'authenticated' })`) so every downstream log line automatically includes `user_id`.
- **`nestjs-cls` (`AsyncLocalStorage`)**: Registered globally via `ClsModule.forRoot({ global: true, middleware: { mount: true } })` in [app.module.ts](../../apps/core/src/app.module.ts). Gives every HTTP request an isolated async context — services can inject `ClsService<AuthClsStore>` without prop-drilling `userId` through every method signature.
- **Custom Parameter Decorator (`@CurrentUser()`)**: [current-user.decorator.ts](../../apps/core/src/auth/decorators/current-user.decorator.ts) uses `createParamDecorator` + `ClsServiceManager.getClsService()` (falling back to `request.user` in unit tests) to inject the authenticated user or a projected field (e.g. `@CurrentUser('id')`) cleanly into controller handlers.
- **Atomic Registration & Credential Security** ([auth.service.ts](../../apps/core/src/auth/auth.service.ts)):
  - Passwords are hashed with `argon2` (`argon2id`) **before** opening `db.transaction` (avoids holding a DB connection pool slot during CPU/memory-heavy hashing).
  - `user_identities` + `user_auth_accounts` (`provider: 'credentials'`) + `sessions` are inserted inside one `db.transaction`; both a pre-check and Postgres `23505` unique violation mapping return `409 Conflict`.
  - `login` returns the exact same `401 Unauthorized` message for unknown email, wrong password, or inactive user to prevent user enumeration.
- **Signed HTTP-only Session Cookies, Dual Expiry & Soft Revocation (`revoked_at`)**:
  - The browser stores a cookie named `fin_folio_sid` whose value looks like `<sessionId>.<hmac-sha256>` (a session UUID plus a secret cryptographic signature). We verify that signature with `crypto.timingSafeEqual` (a constant-time comparison so hackers can't guess the signature by timing responses). Even if someone stole a read-only copy of the `sessions` table, they still couldn't forge a valid `fin_folio_sid` cookie without the server's `SESSION_SECRET`.
  - Cookie flags: `httpOnly: true` (JavaScript in the browser cannot read `fin_folio_sid`, blocking XSS theft), `sameSite: 'lax'` (prevents most cross-site forgery/CSRF attacks while still letting normal links work), `secure: isProduction` (HTTPS-only in production), `path: '/'`, `maxAge` matching the session's lifetime.
  - Every request checks **two** clocks: absolute expiry (`expiresAt`, e.g., 7 days max no matter what) and sliding inactivity (`lastActivityAt + inactivityTimeoutMinutes`, e.g., idle for 24 hours). Valid requests refresh `lastActivityAt`.
  - **Soft revocation (`sessions.revoked_at`)**: Instead of immediately deleting a row on logout or expiry, we stamp `revoked_at = NOW()`. Active lookups filter `WHERE revoked_at IS NULL`, so a revoked `fin_folio_sid` cookie is immediately rejected (`401`). A periodic purge job keeps `sessions` small over time, while long-term security history belongs in a separate `audit_logs` table so hot auth lookups stay fast.
- **Reading Generic Transaction Syntax (`transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>`)**:
  - `<T>` is a **TypeScript Generic** — a placeholder for whatever type the callback returns (for example, `AuthResult` when registering a user).
  - `fn` is a callback function you pass in; it receives `tx` (a `DbExecutor`, meaning an active database transaction handle) and returns a `Promise<T>` (an async result of type `T`).
  - The outer `: Promise<T>` means `transaction(...)` itself returns a Promise resolving to that exact same type `T` — so TypeScript knows the return type without you repeating it, and if any step inside `fn` throws an error, Postgres rolls back all changes automatically.

## 6. Domain API Design (`AccountsModule`)

Implemented in `apps/core/src/accounts/` (`AccountsController` → `AccountsService` → `AccountsRepository`):

- **Static Routes Before Dynamic Params (`GET /summary` before `GET /:id`)**:
  - NestJS (and Express underneath) matches routes top-to-bottom in the order they are written in `AccountsController`.
  - If `@Get(':id')` appeared above `@Get('summary')`, a request to `GET /api/accounts/summary` would be treated as `id = "summary"` and fail UUID validation (`400`)! Always declare fixed paths like `@Get('summary')` **before** wildcard parameter paths like `@Get(':id')`.
- **Exact Money Math with `BigInt` Cents (`accounts.money.ts`)**:
  - Regular JavaScript `number` uses binary floating-point math, where `0.1 + 0.2 === 0.30000000000000004` — unacceptable for bank balances.
  - Because our Postgres `numeric(18, 2)` columns come back from Drizzle as exact strings (like `"1250.50"`), `parseDecimalToCents` converts them into whole-number cents stored in a `BigInt` (`125050n`), adds/subtracts with zero rounding error, and `formatCentsToDecimal` formats the result back to `"1250.50"`.
- **Strict Partial Updates (`updateAccountSchema` with `.strict()`)**:
  - On `PATCH /api/accounts/:id`, we only allow editing metadata (`name`, `institutionName`, `creditLimit`, `isActive`). Adding `.strict()` to the Zod schema causes `ZodValidationPipe` to reject unknown keys (like `balance`, `type`, or `currency`) with `400 Bad Request` instead of silently ignoring them — protecting ledger integrity so balances only change through real transactions.
- **Soft-Archiving (`DELETE /api/accounts/:id`) & Ownership Isolation**:
  - Deleting an account does **not** run SQL `DELETE` (which would wipe out its transaction history). Instead, `AccountsRepository.archiveByIdAndUser` sets `isActive = false`, hiding it from default lists and Net Worth totals while preserving history.
  - Every query includes `AND user_identity_id = currentUser.id`. If User B requests User A's account ID, we return `404 Not Found` (not `403 Forbidden`) so attackers can't even probe whether an account ID exists.
- **Tree Building, System Row Protection (`403` vs `404`) & Cycle Detection (`CategoriesModule`)**:
  - **Flat rows → Nested tree in $O(n)$**: Postgres stores categories as flat rows with a self-referencing `parent_category_id` column. In `CategoriesService.list`, we place every row in a `Map<id, node>` and link each child to its parent's `children` array in one linear pass (if a parent isn't in the filtered result, e.g. `scope=user` under a system parent, we promote the node to a root so nothing disappears).
  - **`403 Forbidden` vs `404 Not Found` for shared vs private rows**: System categories (`isSystem = true`) are intentionally visible to everyone, so if a user tries to `PATCH` or `DELETE` one, we return `403 Forbidden` ("you can see it, but you're not allowed to change it"). By contrast, another user's private category returns `404 Not Found` so we never leak that it exists.
  - **Multi-hop cycle detection on self-referencing tables**: A database foreign key alone cannot stop `A → B → C → A`. Before saving a new `parentCategoryId` on `PATCH`, `CategoriesService` walks up the ancestor chain of the proposed parent — if it encounters the category's own `id`, it rejects the update with `400 Bad Request`.
- **Atomic Ledger Balances & Paired Transfers (`TransactionsModule`)**:
  - **SQL relative delta (`balance = balance + delta::numeric`)**: When a transaction is created, edited, or deleted, `TransactionsService` wraps both the transaction query and `AccountsRepository.adjustBalanceByIdAndUser` inside one `transactionsRepository.transaction(async tx => ...)`. Using a relative SQL addition (`balance + delta`) instead of reading `balance` in Node.js, adding in JS, and writing back prevents **lost updates** if two requests modify the same account at the same time.
  - **Status-aware balance effects (`computeBalanceEffectCents`)**: Only `status = 'posted'` transactions change an account's balance (`+amount` for `credit`, `-amount` for `debit`). `pending` and `cancelled` rows have `0` effect, so changing a transaction from `pending` → `posted` applies its delta and `posted` → `cancelled` cleanly reverses it.
  - **1:1 reciprocal transfer linking**: In `createTransfer`, we insert the `debit` leg first, then insert the `credit` leg pointing to the `debit` leg's ID, and finally update the `debit` leg to point back to the `credit` leg's ID — all inside one Postgres transaction so the database never sees a half-linked transfer. And `GET /api/transactions/summary/monthly` filters `transfer_transaction_id IS NULL` so moving money between your own accounts never inflates income or expenses.
- **Partial Unique Indexes & Parent→Subcategory Roll-Up (`BudgetsModule`)**:
  - **Why two partial unique indexes for nullable `category_id`?** In PostgreSQL, `NULL != NULL` inside a standard `UNIQUE(user_identity_id, month, currency, category_id)` index — meaning a single unique index would accidentally allow _multiple_ overall budgets (`category_id IS NULL`) for the same month! Creating two **partial unique indexes** — one with `WHERE category_id IS NULL` and one with `WHERE category_id IS NOT NULL` — enforces "at most one overall budget AND at most one budget per category" directly in Postgres.
  - **Why `ON DELETE CASCADE` on `budgets.category_id` (unlike `transactions.category_id` which uses `SET NULL`)?** If a user deletes a custom category, we want past transactions to survive as "Uncategorized" (`SET NULL`), whereas turning a deleted category's budget into `category_id = NULL` would silently turn it into an overall monthly budget (or crash against the overall unique index). `CASCADE` cleanly removes the obsolete category budget instead.
  - **Subcategory roll-up in `BudgetsService`**: When computing `spent` for a parent category budget (like `Food`), `BudgetsService` traverses the user's category tree to collect all descendant IDs (like `Restaurants`, `Groceries`) and sums all `posted` non-transfer `debit` expenses across that whole branch.
- **1:1 Table Extension Pattern & Cross-Module Validation (`LoansModule`)**:
  - **Why a separate `loan_details` table instead of extra columns on `financial_accounts`?** Most accounts (savings, wallets, credit cards) do not have a loan principal, interest rate, EMI amount, or tenure. Putting those columns directly on `financial_accounts` would leave them `NULL` on most rows. Instead, `loan_details` acts as a **1:1 extension table**: its `financial_account_id` column is both a foreign key to `financial_accounts.id` (`ON DELETE CASCADE`) and marked `UNIQUE`, so Postgres guarantees at most one `loan_details` row per account. Deleting a loan via `DELETE /api/loans/:id` removes only the `loan_details` row and leaves the underlying `financial_accounts` ledger intact.
  - **Cross-module validation (`LoansService` + `AccountsRepository`)**: Because `AccountsModule` exports `AccountsRepository`, `LoansModule` simply imports `AccountsModule` and injects `AccountsRepository` into `LoansService` (never writing SQL against `financial_accounts` inside `LoansService`). Before creating a row, `LoansService.create` checks that the account exists and belongs to the user (`404 Not Found`), that `account.type === 'loan'` (`400 Bad Request`), and that no `loan_details` row already exists (`409 Conflict`, also catching Postgres unique-violation error code `23505` in case two requests race).
  - **Immutable links & merged-date validation on `PATCH`**: `updateLoanSchema` uses `.strict()` so trying to reassign `financialAccountId` fails immediately with `400 Bad Request`. When updating only `startDate` or only `nextDueDate`, `LoansService.update` merges the incoming value with the existing row's date before checking `mergedNextDueDate >= mergedStartDate` so a partial update can never leave a loan with a due date earlier than its start date.

## 7. Interview Q&A

- **Why use Dependency Injection in NestJS?**
  Decouples classes from concrete dependencies, makes unit testing trivial (swap `DB` or services with mocks via `Test.createTestingModule`), and centralizes lifecycle management (singletons, shutdown hooks).
- **Difference between Middleware, Guards, Pipes, and Interceptors?**
  - _Middleware_: runs before route matching; no access to `ExecutionContext` (controller/handler metadata).
  - _Guards_: run after middleware with full `ExecutionContext` (can read decorators like `@Public()` or `@Roles()`); purpose-built for auth.
  - _Pipes_: transform/validate route arguments right before the handler runs.
  - _Interceptors_: wrap execution before AND after the handler using RxJS observables (timing, transforming responses, caching).
- **Why validate env vars at startup (Zod in `configuration.ts`)?**
  Fail-fast principle: a missing `DATABASE_URL` or missing production `SESSION_SECRET` crashes immediately at boot with a clear error instead of failing unpredictably on the first user request in production.
- **Why does `app.close()` matter in e2e tests?**
  Without `app.close()`, open connections like `pg.Pool` keep Node's event loop alive, causing Jest open-handle warnings or hung CI runs.
- **Why HTTP-only cookies + DB sessions instead of storing JWTs in `localStorage`?**
  `localStorage` is readable by any JS on the page (XSS immediately steals long-lived tokens), and stateless JWTs cannot be revoked instantly on logout or inactivity timeout. Server-side sessions in HTTP-only cookies are inaccessible to JS, immediately revocable on `/logout`, and cleanly enforce sliding inactivity timeouts.
- **What are the main alternatives to `fin_folio_sid` (DB-backed `HttpOnly` session cookies) for authentication?**
  1. **Stateless JWT (Access Token + Refresh Token)**: Server signs a JSON Web Token with user info (`sub`, `exp`) and sends it to the client; client sends `Authorization: Bearer <token>` on each request. _Pros_: no DB lookup per request, easy across mobile apps + multiple microservices + cross-domain APIs. _Cons_: access tokens can't be revoked before they expire (so you keep them short-lived, e.g., 15 min, and pair them with a DB-stored refresh token — which brings back a DB table anyway), and storing tokens in `localStorage` is vulnerable to XSS.
  2. **Redis-backed Sessions (same `fin_folio_sid` cookie, faster store)**: Exact same browser cookie (`fin_folio_sid`), except `AuthRepository` reads/writes sessions in **Redis** (in-memory) instead of PostgreSQL. _Pros_: sub-millisecond lookups and automatic TTL expiry without a purge job. _Cons_: adds another piece of infrastructure to host and pay for.
  3. **OAuth 2.0 / OIDC ("Sign in with Google / GitHub")**: Delegate password verification to Google/GitHub; your backend still creates a local session (`fin_folio_sid`) or JWT afterward. Note: Fin-Folio's `user_auth_accounts` table already has a `provider` column (`'credentials'`), so adding `'google'` later requires zero schema rewrite.
  4. **Passwordless (Magic Links / Email OTP / Passkeys-WebAuthn)**: User signs in via a one-time email link/code or FaceID/TouchID instead of a password; backend still issues a session cookie (`fin_folio_sid`) or JWT after verification.
  5. **Managed Auth Providers (Clerk, Auth0, Supabase Auth, Better Auth)**: Drop-in third-party auth handling login UI, OAuth, MFA, and email verification. _Pros_: fast to ship. _Cons_: vendor lock-in and monthly per-user pricing at scale.
- **Why use `crypto.timingSafeEqual` when verifying HMAC signatures or tokens?**
  Standard string comparison (`===`) short-circuits on the first mismatched byte, leaking signature bytes via response-time side channels. `timingSafeEqual` compares fixed-length buffers in constant time.
- **How does `nestjs-cls` / `AsyncLocalStorage` isolate concurrent requests in single-threaded Node.js?**
  Node's `AsyncLocalStorage` binds a store reference to the current async execution tree (`Promise` continuations, timers, DB callbacks) started in `ClsMiddleware`, so concurrent requests never overwrite each other's `user` or `requestId`.
- **Why use the Repository Pattern in NestJS instead of querying Drizzle directly inside services?**
  Separates business rules (hashing, expiry math, conflict handling) from SQL/ORM mechanics, makes service unit tests clean (mock `authRepository.findSessionWithUser` instead of mocking fluent `.select().from().innerJoin().where().limit()` chains), and keeps transaction composition clean via an optional `executor: DbExecutor = this.db` parameter.
- **Why avoid JavaScript `number` for financial calculations, and how do you handle money safely in Node/TypeScript?**
  JS `number` is IEEE-754 double-precision float, which cannot represent base-10 fractions like `0.1` or `0.2` accurately and loses integer precision above `2^53 - 1` (`Number.MAX_SAFE_INTEGER`). Store money as `NUMERIC(18, 2)` in Postgres, transport it as strings in JSON, and compute sums in integer minor units (cents) using `BigInt` (or a decimal library like `decimal.js`).
- **Why return `404 Not Found` instead of `403 Forbidden` when User B requests User A's private resource by ID?**
  Returning `403` confirms to an attacker that the resource ID exists in the database (an IDOR / resource-enumeration leak). Returning `404` makes "doesn't exist" and "belongs to someone else" indistinguishable.
- **What is a Custom Provider in NestJS, and why does `AssistantModule` use `LLM_PROVIDER = Symbol('LLM_PROVIDER')` with `useExisting`?**
  In NestJS, a **provider** is any class or value NestJS creates and injects into other classes (services, repositories, or external SDK adapters). Because TypeScript `interface`s (like `LlmProvider`) are erased at runtime, NestJS cannot look up an interface by name. So we define a unique runtime token `LLM_PROVIDER = Symbol('LLM_PROVIDER')`, bind it in `AssistantModule` via `{ provide: LLM_PROVIDER, useExisting: GeminiLlmProvider }`, and inject it in `AssistantService` via `@Inject(LLM_PROVIDER) private readonly llmProvider: LlmProvider`. This decouples `AssistantService` from Google's `@google/genai` SDK (Dependency Inversion Principle), lets tests swap in a fake provider via `.overrideProvider(LLM_PROVIDER).useValue(fake)` with zero network calls, and lets us switch to OpenAI/Anthropic/Ollama later by changing one line in `AssistantModule`.
