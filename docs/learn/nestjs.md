# NestJS & Backend Architecture — Notes & Interview Prep

> Grounded in Fin-Folio's `apps/core` and workspace NestJS modules (`@fin-folio/db`, `@fin-folio/o11y`).
> _(Note: **NestJS** is our backend framework — different from **Next.js**, which is a full-stack React framework.)_

## 1. Core Building Blocks

- **Module (`@Module`)**: Organizes a cohesive feature (e.g. `AuthModule`, `AccountsModule`). Declares `imports`, `controllers`, `providers`, and `exports`. `@Global()` makes a module's exports available everywhere without re-importing (used for `ConfigModule`, `DbModule`, `O11yModule`).
- **Controller (`@Controller`)**: Handles HTTP routing, request parsing, and response serialization. Should stay thin — no business logic or raw SQL.
- **Provider / Service (`@Injectable`)**: Holds business logic and data access. Managed by NestJS's **Dependency Injection (DI)** container (singleton-scoped by default).
- **Custom Injection Tokens**: When injecting non-class values (like a Drizzle `db` instance or Pino logger), register `{ provide: DB, useValue: db }` and inject via `@Inject(DB) private readonly db: Db`.

## 2. Dynamic Modules: `forRoot` vs `forRootAsync`

In Fin-Folio's [db.module.ts](../../packages/db/src/nestjs/db.module.ts) & [app.module.ts](../../apps/core/src/app.module.ts):

- **`forRoot(config)`**: Synchronous — evaluates arguments at module-definition time (when Node imports the file). **Gotcha**: `process.env.DATABASE_URL` wasn't loaded from `.env.local` yet because `ConfigModule.forRoot()` runs later during bootstrap!
- **`forRootAsync({ inject: [ConfigService], useFactory })`**: Defers creation until NestJS resolves dependencies, so `ConfigModule` loads `.env.local` and runs Zod validation **before** `createDb(...)` runs.

## 3. Request Lifecycle (Order of Execution)

Every HTTP request flows through NestJS in this exact order:

1. **Middleware** — Express-level, runs before routing (e.g. `cookie-parser`, `RequestIdMiddleware` setting `X-Request-Id` + `AsyncLocalStorage`).
2. **Guards** (`CanActivate`) — AuthN/AuthZ; returns `true`/`false` or throws `401`/`403` (upcoming: `SessionAuthGuard`).
3. **Interceptors (before)** — Wrap handler execution (logging, caching, response shaping).
4. **Pipes** (`PipeTransform`) — Validate/transform inputs (e.g. our [ZodValidationPipe](../../apps/core/src/common/pipes/zod-validation.pipe.ts) turns invalid payloads into structured `400 Bad Request`).
5. **Controller → Service** — Route handler runs.
6. **Interceptors (after)** — Post-process response.
7. **Exception Filters** (`ExceptionFilter`) — Catch thrown errors and return consistent JSON (our `GlobalExceptionFilter` in `@fin-folio/o11y`).

## 4. App Bootstrap & Graceful Shutdown

In [app.setup.ts](../../apps/core/src/app.setup.ts):

- **Shared `configureApp(app)`**: Used by both `main.ts` and e2e tests so tests run the exact same middleware, CORS, and `/api` prefix as production.
- **`enableShutdownHooks()`**: Listens for `SIGTERM`/`SIGINT` and invokes `onModuleDestroy()` hooks — e.g. `DbModule` closes the `pg.Pool` (`pool.end()`) and `O11yModule` flushes Pino logs so requests/logs aren't dropped on deploy.
- **CORS with `credentials: true`**: Required when a browser SPA (`localhost:5173`) sends HTTP-only session cookies to the API (`localhost:3000`). With `credentials: true`, `origin` **cannot** be `*` — it must be an explicit allowlist (`CORS_ORIGIN`).

## 5. Interview Q&A

- **Why use Dependency Injection in NestJS?**
  Decouples classes from concrete dependencies, makes unit testing trivial (swap `DB` or services with mocks via `Test.createTestingModule`), and centralizes lifecycle management (singletons, shutdown hooks).
- **Difference between Middleware, Guards, Pipes, and Interceptors?**
  - _Middleware_: runs before route matching; no access to `ExecutionContext` (controller/handler metadata).
  - _Guards_: run after middleware with full `ExecutionContext` (can read decorators like `@Public()` or `@Roles()`); purpose-built for auth.
  - _Pipes_: transform/validate route arguments right before the handler runs.
  - _Interceptors_: wrap execution before AND after the handler using RxJS observables (timing, transforming responses, caching).
- **Why validate env vars at startup (Zod in `configuration.ts`)?**
  Fail-fast principle: a missing `DATABASE_URL` crashes immediately at boot with a clear error instead of failing unpredictably on the first user request in production.
- **Why does `app.close()` matter in e2e tests?**
  Without `app.close()`, open connections like `pg.Pool` keep Node's event loop alive, causing Jest open-handle warnings or hung CI runs.
