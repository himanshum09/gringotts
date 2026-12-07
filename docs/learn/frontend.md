# Frontend (React 19, Vite, TanStack Query) — Notes & Interview Prep

> Living guide for `apps/web-app`. Updated with real Fin-Folio examples as we build each frontend milestone.

---

## 1. Vite Dev Proxy vs CORS (FE-0)

### What is the problem?

In local development, Fin-Folio runs two separate servers on your machine:

- **Frontend (`apps/web-app`)**: Vite dev server at `http://localhost:5173`
- **Backend (`apps/core`)**: NestJS API server at `http://localhost:3000`

To a web browser, two URLs with different ports (`:5173` vs `:3000`) are **different origins**. If the React app calls `fetch('http://localhost:3000/api/accounts')` directly:

1. The browser triggers **CORS** (Cross-Origin Resource Sharing) checks and extra `OPTIONS` preflight requests.
2. Sending and receiving authentication cookies across different origins is stricter and more error-prone in modern browsers.

### How Fin-Folio solves it (`apps/web-app/vite.config.ts`)

Instead of calling `http://localhost:3000` directly from the browser, the frontend calls relative paths like `/api/accounts` and `/health` (which go to `http://localhost:5173`). Vite's built-in dev proxy forwards those requests server-to-server to `apps/core`:

```ts
const apiTarget = process.env.VITE_API_TARGET ?? 'http://localhost:3000';

server: {
  proxy: {
    '/api': { target: apiTarget, changeOrigin: true },
    '/health': { target: apiTarget, changeOrigin: true },
  },
}
```

Because the browser only ever talks to `http://localhost:5173`, every API request is **same-origin**. No CORS preflights, and cookies behave identically to production (where a reverse proxy like Nginx/Cloudflare routes `/api/*` to the backend and everything else to the frontend).

> **Why proxy `/health` separately?** In `apps/core/src/app.setup.ts`, NestJS applies the global `/api` prefix to all routes _except_ `health` (`exclude: ['health']`), so the health check lives at `GET /health`.

---

## 2. `credentials: 'include'` & `HttpOnly` Cookies (`apiFetch`)

### How Fin-Folio handles auth cookies

When a user logs in (`POST /api/auth/login`), NestJS sets a signed session cookie named `fin_folio_sid` with the `HttpOnly` flag.

- **`HttpOnly`** means **JavaScript in the browser cannot read the cookie** (`document.cookie` won't show it). That protects the session from XSS (Cross-Site Scripting) attacks — even if malicious JS ran on the page, it could not steal the token like it could from `localStorage`.
- Because JS can't read `fin_folio_sid` to attach it manually as an `Authorization: Bearer ...` header, we tell the browser's `fetch` API to automatically attach cookies using `credentials: 'include'`.

In `apps/web-app/src/lib/api-client.ts`, our central `apiFetch<T>()` wrapper always sets this for every request:

```ts
const response = await fetch(path, {
  ...rest,
  headers,
  body: serializedBody,
  credentials: 'include', // Browser automatically attaches HttpOnly fin_folio_sid cookie
});
```

It also:

- Automatically sets `Content-Type: application/json` and runs `JSON.stringify(body)` when you pass a JS object as `body`.
- Handles `204 No Content` (like `POST /api/auth/logout` or `DELETE /api/budgets/:id`) without crashing on `response.json()`.
- Parses NestJS's `{ statusCode, message, error }` JSON error payload into a typed `ApiError` (`status`, `message`, `details`) so React components and TanStack Query can inspect `error.status`.

---

## 3. Server State vs Local UI State (TanStack Query)

### Why not store API data in `useState` + `useEffect`?

Beginner React apps often fetch data inside `useEffect` and save it into `useState`. That quickly breaks down because **server state** (data owned by the backend database, like accounts, budgets, or `/health`) is fundamentally different from **client/UI state** (like whether the AI sidebar is open):

- Server state can go stale, needs caching across pages, deduplication when two components ask for the same data, background refetching, loading/error states, and smart retries.
- **TanStack Query** (`@tanstack/react-query`) manages all of that declaratively via a shared `QueryClient` (`apps/web-app/src/lib/query-client.ts`):

```ts
const NON_RETRYABLE_STATUSES = new Set([401, 403, 404]);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, // Treat fetched data as fresh for 30s before refetching
      retry: (failureCount, error) => {
        if (error instanceof ApiError && NON_RETRYABLE_STATUSES.has(error.status)) {
          return false; // Don't retry auth/permission/not-found errors
        }
        return failureCount < 2;
      },
    },
  },
});
```

- **Local UI state** stays in plain `useState` — for example, `const [aiSidebarOpen, setAiSidebarOpen] = useState(true)` in `AppShell.tsx`.
- **Server state** uses `useQuery` — for example, `useQuery({ queryKey: ['api-health'], queryFn: checkApiHealth, refetchInterval: 30_000 })` in `AppShell.tsx` to power the live `API Online / API Offline` indicator pill.

---

## 4. Layout Routes & `<Outlet />` (React Router)

Instead of repeating the top navigation bar and AI sidebar inside every page (`DashboardPage`, `SpendingPage`, `AccountsPage`, etc.), `apps/web-app/src/App.tsx` defines a **layout route**:

```tsx
<Routes>
  <Route element={<AppShell />}>
    <Route index element={<DashboardPage />} />
    <Route path="spending" element={<SpendingPage />} />
    <Route path="budgeting" element={<BudgetingPage />} />
    <Route path="debt" element={<DebtPage />} />
    <Route path="accounts" element={<AccountsPage />} />
    <Route path="*" element={<NotFoundPage />} />
  </Route>
</Routes>
```

- `AppShell` renders the persistent header, `<NavLink>` tabs (which automatically receive `isActive` when the URL matches), and the collapsible AI Assistant sidebar.
- Inside `<main>`, `AppShell` renders `<Outlet />` — a placeholder slot where React Router swaps in whichever child route matches the current URL, **without unmounting or re-rendering the shell** (so the AI sidebar state and header stay intact as you navigate!).

---

## 5. `shadcn/ui`, `cn()`, and Mobile-First Breakpoints (FE-0)

### How `shadcn/ui` differs from traditional UI libraries (MUI, Ant Design, Chakra)

Traditional component libraries ship pre-styled black-box components inside `node_modules`. Customizing them often means fighting CSS overrides or waiting on library updates.

**`shadcn/ui` is not an npm component library** — it is a collection of **copy-owned source files** placed directly in your repo (`apps/web-app/src/components/ui/`):

- **Accessibility & behavior** come from **headless Radix UI primitives** (e.g., `@radix-ui/react-dialog` powers our `Sheet` drawer with automatic focus trapping, `Escape`-to-close, backdrop click handling, and screen-reader ARIA attributes, without shipping any default CSS).
- **Visual styling** is plain Tailwind CSS classes mapped to our Fin-Folio dark navy/indigo CSS variables in `apps/web-app/src/index.css` (`@theme inline`), with variant logic handled by `cva` (`class-variance-authority`) in `Button` and `Badge`.
- Because we own the `.tsx` files in `src/components/ui/`, we can tweak any class or prop directly with zero vendor lock-in.

### What does `cn()` (`apps/web-app/src/lib/utils.ts`) do?

```ts
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- **`clsx`** conditionally joins class strings (ignoring `false`, `null`, and `undefined` — e.g., `isActive && 'bg-primary/15'`).
- **`tailwind-merge`** resolves conflicting Tailwind utility classes so the _last_ one wins predictably. For example, if `Button` has a default `px-4` and a caller passes `className="px-6"`, plain string concatenation produces `"px-4 px-6"` (where CSS source order decides which wins, not prop order!). `twMerge("px-4 px-6")` collapses it cleanly to `"px-6"`.

### Tailwind Mobile-First Breakpoints (`base` → `sm:` → `md:` → `lg:`)

Tailwind CSS is **mobile-first**: unprefixed utility classes apply to **all screen sizes starting from 0px (360px phones)**, and breakpoint prefixes (`sm:` ≥ 640px, `md:` ≥ 768px, `lg:` ≥ 1024px) only layer overrides on _larger_ screens.

In Fin-Folio's `AppShell.tsx`:

- **Base (`< 1024px`, phones & tablets)**: The top header is compact (`h-14`), the hamburger `Button` (`lg:hidden`) opens a left `Sheet` drawer with nav links + the `/health` `Badge`, and the `Sparkles` `Button` (`lg:hidden`) opens the AI Finance Assistant in a right `Sheet` drawer so it never crushes the main content.
- **Desktop (`lg:` and up)**: `hidden lg:flex` reveals the inline `<nav>` links and docked `w-80` left AI sidebar, while `hidden lg:inline-flex` shows the desktop `/health` `Badge` and `Collapse AI View` toggle.

---

## Interview Q&A

**Q1: Why use `HttpOnly` cookies instead of storing a JWT in `localStorage`?**

> `localStorage` is readable by any JavaScript running on the page, so a single XSS vulnerability lets an attacker steal the token permanently. An `HttpOnly` cookie (like Fin-Folio's `fin_folio_sid`) cannot be read by JS at all; the browser attaches it automatically when `credentials: 'include'` is set. Pairing it with `SameSite=Lax` also mitigates common CSRF attacks.

**Q2: What does Vite's `server.proxy` actually do, and does it run in production?**

> It only runs in the **Vite dev server** (`pnpm dev`). It intercepts matching paths (like `/api/*`) on `localhost:5173` and forwards them to the backend (`localhost:3000`), making requests same-origin for the browser. In production, `vite build` outputs static HTML/JS/CSS files, so a reverse proxy (Nginx, Caddy, Cloudflare, or ALB) handles routing `/api/*` to the backend.

**Q3: Why shouldn't TanStack Query retry `401`, `403`, or `404` errors?**

> Those are deterministic client/auth errors, not transient network blips. Retrying a `401 Unauthorized` 3 times just delays redirecting the user to `/login` and adds useless load to the backend. Retrying makes sense for transient failures like network drops or `502`/`503` server errors.

**Q4: What is the difference between `<Link>` and `<NavLink>` in React Router, and what does `end` do on `<NavLink to="/" end>`?**

> Both perform client-side navigation without a full page reload, but `<NavLink>` knows whether its route is currently active and passes `{ isActive }` to `className`. Without `end`, `<NavLink to="/">` would stay active on _every_ route (`/spending`, `/accounts`, etc.) because `/` is a prefix of every path. Adding `end` ensures Dashboard is only highlighted on the exact `/` path.

**Q5: Why pair `clsx` with `tailwind-merge` inside `cn()` instead of using template strings?**

> Template strings concatenate classes blindly, so passing `className="p-2"` to a reusable component that already has `p-6` produces `"p-6 p-2"`. In CSS, whichever rule appears later in the compiled stylesheet wins — not whichever came later in the `className` string. `tailwind-merge` understands Tailwind's utility groups and drops the overridden `p-6`, leaving only `"p-2"`.

**Q6: Why use a headless primitive like `@radix-ui/react-dialog` for a mobile drawer (`Sheet`) instead of a custom `<div>` with `useState`?**

> A naive `<div className="fixed inset-0">` misses critical accessibility and UX details: trapping keyboard `Tab` focus inside the drawer, closing on `Escape`, locking background scroll, restoring focus to the trigger button on close, and wiring `aria-labelledby`/`aria-describedby` for screen readers. Radix handles all of that out of the box while leaving 100% of the styling to Tailwind.

---

## Upcoming Topics (FE-1+)

- **Protected Routes & Auth Flow (FE-1)**: Checking `GET /api/auth/me` on app boot and redirecting unauthenticated users to `/login`.
- **Cache Invalidation & Mutations (FE-2+)**: Invalidating `['accounts']` and `['transactions']` after creating a transaction or transfer.
- **React 19 Rendering Model**: Reconciliation, keys, derived state vs `useEffect` pitfalls.
