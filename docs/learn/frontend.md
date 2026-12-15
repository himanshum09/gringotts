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

## 6. Cookie-Based Auth, Route Guards & Clearing the Cache on Logout (FE-1)

### How does React know if the user is logged in when the cookie is `HttpOnly`?

Because Fin-Folio's session cookie (`fin_folio_sid`) is `HttpOnly`, React JavaScript **cannot read or inspect it** directly. Instead, on app boot, `useCurrentUser()` (`apps/web-app/src/features/auth/useAuth.ts`) asks the backend `GET /api/auth/me` (which automatically includes `fin_folio_sid` via `apiFetch` and `credentials: 'include'`):

```ts
export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    return await apiFetch<AuthUser>('/api/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null; // Not logged in — normal state, not a crash
    }
    throw error;
  }
}
```

Converting `401 Unauthorized` into `null` means TanStack Query treats "signed out" as a clean, settled result (`data: null`) instead of an error state, and `retry: false` ensures we don't stall the redirect with retries.

### `ProtectedRoute` and `PublicOnlyRoute` (Layout Route Guards)

Just like `AppShell`, route guards in React Router are **layout routes** that wrap child routes and render `<Outlet />` when access is allowed:

- **`ProtectedRoute`** (`apps/web-app/src/features/auth/ProtectedRoute.tsx`): Wraps `AppShell` and all private pages (`/`, `/spending`, `/budgeting`, `/debt`, `/accounts`).
  1. While `useCurrentUser()` is `isPending`, it renders `AuthLoadingScreen` so private UI never flashes before the session check finishes.
  2. If `!user`, it returns `<Navigate to="/login" replace state={{ from: location }} />`. Passing `state={{ from: location }}` remembers the URL the user originally tried to open (e.g., `/accounts`), so after logging in they land right back there instead of always being dumped on `/`. Using `replace` avoids trapping the user in a Back-button redirect loop.
  3. Otherwise, it renders `<Outlet />`.
- **`PublicOnlyRoute`** (`apps/web-app/src/features/auth/PublicOnlyRoute.tsx`): Wraps `/login` and `/register`. If a user is _already_ signed in and visits `/login`, it redirects them straight to `location.state?.from?.pathname ?? '/'` instead of showing the login form again.

### Why `useLogout()` calls `queryClient.clear()`

When a user clicks **Sign out** in `AppShell`, `useLogout()` calls `POST /api/auth/logout` (which revokes the session row in PostgreSQL and clears `fin_folio_sid`), then runs:

```ts
onSuccess: () => {
  queryClient.clear();
  queryClient.setQueryData(authKeys.me, null);
},
```

- **`queryClient.clear()`** wipes _every_ cached query in TanStack Query (accounts, balances, transactions, budgets, loans). Without this, if User A signs out and User B logs in on the same browser tab, TanStack Query could briefly show User A's cached financial data while refetching in the background!
- **`queryClient.setQueryData(authKeys.me, null)`** immediately tells `ProtectedRoute` that `user` is `null` without waiting for another `GET /api/auth/me` round-trip, triggering an instant redirect to `/login`.

---

## 7. Cache Invalidation After Mutations, `Intl.NumberFormat` & Accessible Modals (FE-2)

### Refreshing multiple screens automatically with `queryClient.invalidateQueries`

On the Accounts page (`apps/web-app/src/pages/AccountsPage.tsx`), two separate API queries power the UI at the same time:

1. `useAccounts(showArchived)` → fetches `GET /api/accounts` under key `['accounts', 'list', { includeInactive }]`.
2. `useAccountsSummary()` → fetches `GET /api/accounts/summary` under key `['accounts', 'summary']`.

When a user creates, edits, archives, or restores an account, **both** the account list and the Net Worth summary cards are now out of date. Instead of manually updating two separate `useState` arrays, `apps/web-app/src/features/accounts/useAccounts.ts` organizes query keys in a hierarchy (`accountKeys`):

```ts
export const accountKeys = {
  all: ['accounts'] as const,
  list: (includeInactive: boolean) => ['accounts', 'list', { includeInactive }] as const,
  summary: () => ['accounts', 'summary'] as const,
};
```

Every write hook (`useCreateAccount`, `useUpdateAccount`, `useArchiveAccount`) runs one line in `onSuccess`:

```ts
await queryClient.invalidateQueries({ queryKey: accountKeys.all });
```

Because TanStack Query matches query keys **by prefix**, invalidating `['accounts']` automatically marks **every** query starting with `'accounts'` as stale — both active/archived lists (`['accounts', 'list', ...]`) and the Net Worth summary (`['accounts', 'summary']`) — and refetches any active ones in the background so the entire page stays in sync with PostgreSQL.

### Formatting money safely with `Intl.NumberFormat` (`src/lib/format.ts`)

Our backend stores money as exact decimal strings (like `"1250.50"` or `"-450.00"`) alongside a 3-letter ISO currency code (`"USD"`, `"INR"`, `"EUR"`). Rather than hardcoding `"$" + amount`, `formatCurrency(amount, currency)` uses the browser's built-in **`Intl.NumberFormat`** API:

```ts
new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: normalizedCurrency,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(numericAmount);
```

- Passing `undefined` as the locale automatically respects the user's browser locale for thousands separators and symbol placement (`$1,250.50`, `₹1,250.50`, `€1,250.50`).
- Wrapping it in `try/catch` ensures that even if an unusual currency code slips through, the UI gracefully falls back to `CODE 1,250.50` instead of crashing the React tree.

### Accessible Modals with `@radix-ui/react-dialog` (`Dialog` + `AccountFormDialog`)

Our `Dialog` primitive (`apps/web-app/src/components/ui/dialog.tsx`) wraps **`@radix-ui/react-dialog`** — the same headless engine behind `Sheet`, but centered on screen with responsive sizing (`w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] overflow-y-auto`) so forms remain scrollable and never overflow on 360px phones.

In `AccountFormDialog.tsx`, we also use a clean React 19 pattern to reset form fields when switching between **Create** and **Edit** mode: instead of resetting state inside a `useEffect`, we mount an inner `<AccountFormBody key={account ? account.id : 'create'} />` only while `open` is `true`. Changing the `key` tells React to create a fresh component instance with clean initial state and zero extra re-render effects.

---

## 8. Hierarchical Trees, Immutable Filtering & Cycle Prevention (FE-3)

Transaction categories in Fin-Folio are a **tree** (for example, `Food & Dining` → `Groceries` → `Organic`), where each `CategoryTreeNode` has a `children: CategoryTreeNode[]` array returned by `GET /api/categories?view=tree`.

### Recursive Components (`CategoryTreeItem.tsx`)

When you do not know ahead of time how many levels deep a hierarchy goes, you render a **recursive component** — a component that renders itself for each item in `node.children`:

```tsx
export function CategoryTreeItem({ node, depth = 0, expandedIds, ... }: CategoryTreeItemProps) {
  const hasChildren = node.children.length > 0;
  const isExpanded = hasChildren && (forceExpand || expandedIds.has(node.id));

  return (
    <div role="treeitem" aria-expanded={hasChildren ? isExpanded : undefined}>
      {/* Row for this category: chevron toggle, name, System/Custom badge, action buttons */}
      {isExpanded && (
        <div role="group" className={depth < 4 ? 'ml-3 pl-3 sm:ml-5 sm:pl-6' : 'ml-2 pl-2'}>
          {node.children.map(child => (
            <CategoryTreeItem key={child.id} node={child} depth={depth + 1} expandedIds={expandedIds} ... />
          ))}
        </div>
      )}
    </div>
  );
}
```

- **Why keep `expandedIds: Set<string>` in `CategoriesPage` instead of local `useState` inside each `CategoryTreeItem`?** Lifting expand/collapse state into a single `Set<string>` in the parent makes **Expand all / Collapse all** trivial (replace the `Set` with `collectExpandableIds(tree)` or `new Set()`), and lets search automatically expand matching branches via `forceExpand={hasSearchQuery}`.
- **Mobile safety**: Indentation scales gently (`pl-3 sm:pl-6`) and stops adding large left margins after `depth >= 4`, so even deeply nested custom categories never cause horizontal overflow on 360px screens.

### Immutable Tree Filtering (`filterCategoryTree` in `category.utils.ts`)

When the user types `"Groceries"` in the search box, we want to hide unrelated categories **while keeping the ancestor chain** (`Food & Dining` → `Groceries`) so the user still sees where the match lives.

Critically, we **never mutate** the `CategoryTreeNode` objects returned by TanStack Query's cache (`node.children = ...` would corrupt the cached tree for the whole app). Instead, `filterCategoryTree(nodes, query)` returns brand-new shallow copies (`{ ...node, children: matchingChildren }`) while leaving the original cached objects untouched.

### Preventing Parent-Child Cycles (`collectDescendantIds` + `CategorySelect`)

In **Edit** mode (`CategoryFormDialog.tsx`), a user can move a custom category under a different parent (`parentCategoryId`). If `Food` is the parent of `Dining`, setting `Food`'s parent to `Dining` would create an infinite loop (`Food → Dining → Food`).

- In `category.utils.ts`, `collectDescendantIds(categories, category.id)` walks down the edited category's subtree and returns a `Set<string>` containing **the category itself plus all of its descendants**.
- We pass that `Set` as `excludeIds` to our reusable `CategorySelect` component, which hides those invalid parents before the user can even pick them.
- **Defense in depth**: The backend (`CategoriesService.assertNoCycle()`) still validates every `PATCH /api/categories/:id` request in case someone calls the API directly with `curl` or a stale tab.

---

## 9. Cross-Feature Cache Invalidation, Recharts, & Responsive Tables (`features/transactions/` — FE-4)

### Cross-Feature Cache Invalidation (`useTransactions.ts`)

In Fin-Folio, creating, editing, or deleting a posted transaction — or recording an own-account transfer — does not just change the `transactions` table. The NestJS backend (`TransactionsService`) also atomically updates `financial_accounts.balance` inside the same PostgreSQL transaction.

If `useCreateTransaction()` only invalidated `transactionKeys.all`, the Spending page would show the new expense while `/accounts` (and the Net Worth summary) would still display **stale balances** from TanStack Query's cache until `staleTime` expired.

To keep both features 100% in sync, every mutation in `apps/web-app/src/features/transactions/useTransactions.ts` invalidates **both** query key prefixes in parallel:

```ts
export function useCreateTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateTransactionPayload) => createTransaction(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: transactionKeys.all }),
        queryClient.invalidateQueries({ queryKey: accountKeys.all }),
      ]);
    },
  });
}
```

- Because `transactionKeys.all` (`['transactions']`) is a prefix of both `transactionKeys.list(filters)` and `transactionKeys.monthlySummary(month)`, invalidating it refreshes both the paginated ledger and the monthly KPI/chart summary.
- Invalidating `accountKeys.all` (`['accounts']`) refreshes both `useAccounts()` (account balances in dropdowns and `/accounts`) and `useAccountsSummary()` (multi-currency Net Worth cards).

### Responsive Charts with `recharts` (`MonthlyOverviewSection.tsx`)

Charts render as SVG elements whose width and height must be known at render time. Hardcoding `<PieChart width={320} height={240}>` breaks on narrow 360px phones or wide desktop cards.

In `MonthlyOverviewSection.tsx`, we wrap `<PieChart>` inside Recharts' `<ResponsiveContainer width="100%" height="100%">`, placed inside a parent container with an **explicit height** and `min-w-0`:

```tsx
<div className="h-56 w-full min-w-0 lg:col-span-5">
  <ResponsiveContainer width="100%" height="100%">
    <PieChart>
      <Pie data={slices} dataKey="value" nameKey="name" innerRadius={56} outerRadius={88} />
      <Tooltip content={<ExpenseChartTooltip />} />
    </PieChart>
  </ResponsiveContainer>
</div>
```

- **Why the parent needs `h-56` and `min-w-0`**: `ResponsiveContainer` uses a `ResizeObserver` to measure its parent. Without a fixed height (like `h-56`), the parent collapses to `0px` tall and the chart disappears. Inside CSS Grid/Flexbox, `min-w-0` allows the chart column to shrink cleanly on mobile instead of overflowing past 360px.
- **Recharts v3 slice colors**: Instead of the deprecated `<Cell>` component, Recharts v3 reads the `fill` property directly from each object in the `slices` data array.

### Mobile Stacked Cards vs. Desktop Table (`TransactionList.tsx`)

A 7-column financial table (`Date | Description | Account | Category | Status | Amount | Actions`) is comfortable on desktop (`md+`) but forces awkward horizontal scrolling on a 360px phone.

Rather than squeezing tiny text into a mobile table, `TransactionList.tsx` renders **two tailored layouts** from the same `transactions` array using Tailwind responsive visibility classes:

- **Mobile (`< md`, `md:hidden`)**: Stacked `Card` items showing the description/payee, signed amount, account + date, status/transfer/category badges, and full-width touch-friendly Edit/Delete buttons (`min-h-9`).
- **Desktop (`md+`, `hidden md:block`)**: A scannable dark `<table>` with right-aligned `tabular-nums` amounts and compact icon action buttons.

---

## 10. Monthly Budgeting: Accessible Progress Bars & 3-Way Cache Invalidation (FE-5)

### Accessible ARIA Progress Bars (`BudgetCard.tsx`)

A progress bar built only from nested `<div>` elements is invisible to screen readers unless you add the standard WAI-ARIA `progressbar` attributes:

- `role="progressbar"` tells assistive technology this container represents progress toward a target.
- `aria-label` names _which_ budget the bar belongs to (for example, `"Groceries budget progress"`).
- `aria-valuemin={0}` and `aria-valuemax={100}` define the numeric range.
- `aria-valuenow` gives the current numeric value inside `[0, 100]`.
- `aria-valuetext` lets you provide a human-friendly spoken string (for example, `"118.5% used"`), which is especially important when spending exceeds 100% of the budget.

### Clamping Visual Bar Widths vs. Showing Exact Percentages

In `BudgetCard.tsx`, the backend (`BudgetsService`) returns `percentUsed` as an exact number that can exceed `100` (for example, `118.5` when you spent \$592.50 against a \$500.00 limit). If you passed `style={{ width: '118.5%' }}` directly to the inner fill `<div>`, the bar would overflow outside its track (or require clipping that hides intent).

Instead, we **separate visual width from displayed data**:

```tsx
const clampedPercent = Math.min(Math.max(budget.percentUsed, 0), 100);
const formattedPercent = `${budget.percentUsed.toFixed(1)}%`;

<div
  role="progressbar"
  aria-label={`${scopeTitle} budget progress`}
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={Math.round(clampedPercent)}
  aria-valuetext={`${formattedPercent} used`}
  className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
>
  <div
    className={cn('h-full rounded-full transition-[width] duration-300', statusMeta.barClassName)}
    style={{ width: `${String(clampedPercent)}%` }}
  />
</div>;
```

- The visual fill bar is clamped to `0%–100%` (`bg-positive` under 80%, `bg-warning` at 80–100%, `bg-negative` above 100%).
- Meanwhile, the visible label (`118.5% used`), `aria-valuetext`, and the `"Over by ..."` amount still show the exact un-clamped numbers so users immediately see how far over budget they are.

### 3-Way Cross-Feature Cache Invalidation (`useTransactions.ts` → `budgetKeys.all`)

Budgets in Fin-Folio do not store a separate `spent` column in PostgreSQL — `BudgetsService` computes `spent`, `remaining`, `percentUsed`, and `status` in real time from posted non-transfer `debit` transactions (including parent → subcategory roll-ups).

That means adding, editing, or deleting a transaction on `/spending` now affects **three** separate frontend features at once:

1. `transactionKeys.all` (`['transactions']`) — the transaction list and monthly spending donut chart.
2. `accountKeys.all` (`['accounts']`) — account balances and Net Worth KPIs.
3. `budgetKeys.all` (`['budgets']`) — monthly budget cards (`useBudgets`) and the multi-currency KPI strip (`useBudgetsSummary`).

In `apps/web-app/src/features/transactions/useTransactions.ts`, every transaction mutation invalidates all three prefixes together via `Promise.all(...)`, so navigating to `/budgeting` right after logging an expense always reflects live spending with zero manual refresh.

---

## 11. 1:1 Linked Domain Views, Timezone-Safe Date Diffs & 4-Way Cache Invalidation (FE-6)

### 1:1 Linked Domain Views (`financial_accounts` + `loan_details`)

In Fin-Folio's database, a loan is split across two tables connected 1:1:

- `financial_accounts` (managed on `/accounts`) stores the account name, currency, `type: 'loan'`, and the live `balance` (negative while debt is owed).
- `loan_details` (managed on `/debt`) attaches optional EMI metadata — `principalAmount`, `interestRate`, `emiAmount`, `tenureMonths`, `startDate`, and `nextDueDate` — to one `financial_accounts` row via `financialAccountId`.

On `/debt` (`DebtPage.tsx`), we combine `useAccounts(false)` and `useLoans(includeInactive)` to compute `unlinkedLoanAccounts` (active `loan` accounts that do not yet have a `loan_details` row). That lets the UI guide the user cleanly without confusing errors:

- If the user has **zero** `loan` accounts, a banner links straight to `/accounts` to create one first.
- If the user has **unlinked** `loan` accounts, a banner offers a one-click **Attach details** button that opens `LoanFormDialog` preselected to that account.
- When removing loan details (`DeleteLoanDialog`), the dialog explicitly explains that deleting `loan_details` only removes the EMI/interest metadata — the underlying `financial_accounts` row and its transactions remain untouched.

### Timezone-Safe `YYYY-MM-DD` Calendar Date Diffs (`loan.utils.ts`)

A classic JavaScript bug is passing a date-only string like `'2026-12-10'` directly into `new Date('2026-12-10')` and formatting or comparing it in local time. ECMAScript parses `YYYY-MM-DD` as **UTC midnight**, which becomes **Dec 9** in US timezones (`UTC-5` to `UTC-8`) — causing off-by-one-day "Overdue" badges and DST (Daylight Saving Time) math errors.

In `apps/web-app/src/features/loans/loan.utils.ts`, `getEmiDueStatus()` avoids timezone drift by converting **both** dates to UTC midnight timestamps before subtracting:

```ts
// 1. Parse 'YYYY-MM-DD' explicitly into year/month/day integers -> UTC midnight
const dueUtcMs = Date.UTC(year, month - 1, day);

// 2. Read the user's local calendar date -> UTC midnight
const todayUtcMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

// 3. Exact calendar day difference (no DST 23-hour/25-hour day bugs)
const daysDiff = Math.round((dueUtcMs - todayUtcMs) / 86_400_000);
```

And when formatting `nextDueDate` for display (`formatShortCalendarDate`), we pass `timeZone: 'UTC'` to `Intl.DateTimeFormat`, so `'2026-12-10'` always renders as `Dec 10, 2026` in every timezone on Earth.

### 4-Way Cross-Feature Cache Invalidation (`useTransactions.ts` & `useAccounts.ts` → `loanKeys.all`)

Because `LoansService` calculates `outstandingBalance`, `paidPrincipal`, and `repaymentProgressPct` directly from `financial_accounts.balance` (which updates whenever a repayment transaction or transfer hits a loan account), every mutation in `apps/web-app/src/features/transactions/useTransactions.ts` now invalidates **four** feature caches in parallel via `Promise.all(...)`:

1. `transactionKeys.all` (`['transactions']`) — ledger rows and monthly spending chart.
2. `accountKeys.all` (`['accounts']`) — account balances and Net Worth KPIs.
3. `budgetKeys.all` (`['budgets']`) — monthly budget spent/remaining progress.
4. `loanKeys.all` (`['loans']`) — loan cards (`useLoans`) and debt summary / upcoming EMIs (`useLoansSummary`).

Likewise, `useAccounts.ts` mutations (`useCreateAccount`, `useUpdateAccount`, `useArchiveAccount`) now invalidate both `accountKeys.all` and `loanKeys.all`, so renaming, archiving, or restoring a Loan account on `/accounts` immediately updates `/debt`.

---

## 12. Parallel Independent Dashboard Widgets & Cross-Route Cache Reuse (FE-7)

### Why Every Dashboard Widget Owns Its Own Query & Loading/Error State

`DashboardPage.tsx` (`/`) aggregates data from **five** different backend domains at once: Accounts (`useAccountsSummary`), Monthly Cash Flow (`useMonthlySummary`), Budgets (`useBudgets` + `useBudgetsSummary`), Loans (`useLoansSummary`), and Recent Transactions (`useTransactions`).

A common beginner mistake is blocking the whole page behind one giant loading check:

```tsx
// Anti-pattern: one slow or failing API call hides the entire dashboard
if (accounts.isPending || monthly.isPending || budgets.isPending || loans.isPending) {
  return <FullPageSpinner />;
}
```

Instead, Fin-Folio composes `DashboardPage.tsx` from five independent widgets under `apps/web-app/src/features/dashboard/`:

- `DashboardKpiStrip` (`useAccountsSummary()` + `useMonthlySummary(currentMonth)`)
- `TopSpendingCard` (`useMonthlySummary(currentMonth)`)
- `BudgetHealthCard` (`useBudgets(currentMonth, currency)` + `useBudgetsSummary(currentMonth, currency)`)
- `UpcomingEmisDashboardCard` (`useLoansSummary()`)
- `RecentTransactionsCard` (`useTransactions({ page: 1, limit: 6 })` + `useAccounts(true)` + `useCategoriesFlat()`)

Each widget renders its own **loading skeleton**, **empty state**, and **Retry error banner**. If `/api/loans/summary` is slow or fails, your Net Worth, Top Spending chart, Budget Health, and Recent Transactions still appear immediately without interruption.

### Automatic Request Deduplication & Cross-Route Cache Reuse

You might notice that `useMonthlySummary(currentMonth)` is called in **three** places at the same time on `/` (`DashboardPage.tsx` to collect available currencies, `DashboardKpiStrip.tsx` for Income/Expenses/Net Savings, and `TopSpendingCard.tsx` for the Recharts donut chart).

Does that fire 3 separate HTTP requests? **No!** Because all three pass the exact same TanStack Query key (`transactionKeys.monthlySummary(currentMonth)`), TanStack Query **deduplicates** them automatically:

1. Only **one** `GET /api/transactions/summary/monthly?month=...` request is sent over the network.
2. All three components subscribe to the same shared cache entry and update together when it resolves.
3. Better yet, when you click **"View full spending"** (`/spending`) or **"Manage budgets"** (`/budgeting`) or **"View all loans"** (`/debt`) within `staleTime` (30 seconds), those pages reuse the **exact same query keys** (`accountKeys.summary()`, `transactionKeys.monthlySummary(...)`, `budgetKeys.list(...)`, `loanKeys.summary()`) — so the destination page renders **instantly from cache** with zero loading flash!

### Derived State Without `useEffect` (Currency Switcher)

In `DashboardPage.tsx`, the user can switch currencies when they hold accounts/budgets/loans in more than one currency (e.g., `INR` and `USD`). Rather than syncing `availableCurrencies[0]` into `useState` inside a `useEffect`, we keep only the user's explicit override (`manualCurrency`) in state and derive the active currency inline:

```ts
const selectedCurrency =
  manualCurrency && availableCurrencies.includes(manualCurrency)
    ? manualCurrency
    : (availableCurrencies[0] ?? null);
```

This guarantees `selectedCurrency` is always valid on the very first render with zero extra render passes.

---

## 13. Live AI Chat UI: Lifted State, `useRef` Auto-Scroll & Bounded History (FE-8)

### Lifting Conversation State Across Desktop Sidebar & Mobile `Sheet` (`AppShell.tsx`)

In Fin-Folio, `<AiAssistantPanel />` is rendered in **two** places inside `AppShell.tsx`:

1. Inside the collapsible desktop `<aside>` sidebar on `lg+` screens (`aiSidebarOpen`).
2. Inside the slide-over `<Sheet>` drawer on `< lg` mobile screens (`mobileAiOpen`).

If `messages` state lived _inside_ `AiAssistantPanel`, then collapsing the desktop sidebar (which unmounts `<aside>`) or closing the mobile `Sheet` drawer would wipe the entire chat thread!

Instead, we **lift the hook one level up** into `AppShell.tsx`:

```tsx
const assistantConversation = useAssistantConversation();

// Passed to both mobile Sheet and desktop sidebar:
<AiAssistantPanel conversation={assistantConversation} variant="sheet" />
<AiAssistantPanel conversation={assistantConversation} variant="sidebar" />
```

Because `AppShell` stays mounted as you navigate between `/`, `/spending`, `/budgeting`, and `/debt` — and while you toggle the sidebar or mobile drawer — your conversation stays intact until you click **Clear** or sign out (when `AppShell` unmounts).

### Auto-Scrolling a Chat Thread with `useRef` + `scrollIntoView`

Whenever the user sends a message or the assistant replies, the scrollable thread (`flex-1 min-h-0 overflow-y-auto`) should smoothly scroll to the bottom so the newest bubble is immediately visible.

In `AiAssistantPanel.tsx`, we place an empty `<div ref={bottomRef} />` at the very end of the scrollable container and trigger `scrollIntoView` inside a `useEffect`:

```tsx
const bottomRef = useRef<HTMLDivElement | null>(null);

useEffect(() => {
  bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
}, [messages.length, isPending]);
```

- **Why `useRef` instead of `useState`?** `useRef` holds a direct reference to the real DOM element (`HTMLDivElement`) without causing a re-render.
- **Why `h-full min-h-0` on the panel and `sticky top-16 h-[calc(100vh-4rem)]` on `<aside>`?** By default, flexbox children refuse to shrink smaller than their content (`min-height: auto`), which causes long chat threads to push the composer off the bottom of the screen. Setting `min-h-0` lets `flex-1 overflow-y-auto` scroll internally while keeping the header and input box pinned in place on both desktop and mobile (`h-dvh`).

### Slicing Bounded `history` for Stateless LLM APIs (`useAssistantConversation`)

Fin-Folio's `POST /api/assistant/chat` endpoint is **stateless** — PostgreSQL does not store chat turns in Milestone 1, so the backend only knows what happened earlier in the chat if the frontend sends previous turns in `history`.

To stay within the backend's Zod validation rules (`chatRequestSchema` allows at most **12** history messages, each up to 4,000 characters) and avoid sending broken error banners back to Gemini, `useAssistantConversation` filters and slices `messages` before every request:

```ts
const history: AssistantHistoryItem[] = messages
  .filter(msg => !msg.isError)
  .slice(-12)
  .map(msg => ({
    role: msg.role,
    content: msg.content.slice(0, 4000),
  }));
```

- Only clean `user` and `assistant` turns are forwarded (`!msg.isError`).
- `.slice(-12)` keeps the most recent 12 turns as a sliding window so long conversations never hit `400 Bad Request` or blow up the LLM's context window.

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

**Q7: In a React app using `HttpOnly` session cookies, how do you check auth state on page reload without flashing protected screens?**

> Call a lightweight session endpoint (`GET /api/auth/me`) via `useCurrentUser()` inside a `ProtectedRoute` wrapper. While `isPending` is `true`, render a loading screen (`AuthLoadingScreen`) instead of `<Outlet />`. Map `401` to `null` (with `retry: false`) so unauthenticated users are immediately redirected via `<Navigate to="/login" replace state={{ from: location }} />`.

**Q8: Why is calling `queryClient.clear()` on logout critical in apps using TanStack Query?**

> TanStack Query keeps fetched server responses (like bank balances, transactions, and loan details) in an in-memory cache for the lifetime of the browser tab. Clearing only `['auth', 'me']` leaves private data from the previous user sitting in memory, which could flash on screen if another user signs in on the same device. `queryClient.clear()` guarantees a clean slate between sessions.

**Q9: How does hierarchical query key prefix invalidation work in TanStack Query?**

> Query keys are arrays ordered from general to specific — e.g. `['accounts']` → `['accounts', 'list', { includeInactive: false }]` and `['accounts', 'summary']`. Calling `queryClient.invalidateQueries({ queryKey: ['accounts'] })` matches by prefix, so one invalidation refreshes both the accounts list and the Net Worth summary without having to track every individual query key in every mutation.

**Q10: Why mount a keyed inner form component inside a modal instead of resetting form `useState` inside a `useEffect`?**

> Calling `setState` inside a `useEffect` whenever a `prop` changes causes an extra render pass (first rendering stale data from the previous item, then flashing the new data) and triggers React 19's `react-hooks/set-state-in-effect` warning. Giving the inner form component a `key` (such as `account?.id ?? 'create'`) lets React cleanly unmount the old form and initialize fresh state on the very first render.

**Q11: What is the difference between `useQuery`, `useMutation`, and `useQueryClient` — and why split `onSuccess` between `useLogin` and `LoginPage`?**

> - **`useQuery`** is for reading server data (`GET`); it runs automatically on mount and caches results under a `queryKey`.
> - **`useMutation`** is for writing server data (`POST`/`PATCH`/`DELETE`); it only runs when you call `mutate(...)`.
> - **`useQueryClient`** gives you access to the shared `queryClient` cache (`setQueryData`, `invalidateQueries`, `clear`).
>
> In `useLogin`, `onSuccess` writes the returned `AuthUser` into the cache (`queryClient.setQueryData(authKeys.me, user)`). In `LoginPage`, the per-call `onSuccess` handles UI navigation (`navigate(redirectTo, { replace: true })`). Splitting them keeps **cache/data logic** inside the hook and **UI/routing logic** inside the page.

**Q12: Why use TanStack Query + native `fetch` (`apiFetch`) instead of Redux Toolkit + Axios?**

> About 90% of Fin-Folio's state is **server state** (accounts, transactions, budgets, loans) stored in PostgreSQL — TanStack Query handles caching, loading/error states, and refetching with far less boilerplate than Redux slices + thunks, while local `useState` / URL params handle the remaining UI state. For HTTP, native `fetch` wrapped in `apiFetch` adds zero bundle weight, supports `credentials: 'include'` for our `HttpOnly` `fin_folio_sid` cookie, and natively supports `ReadableStream` for streaming LLM tokens in the AI Finance Assistant later.

**Q13: Does JavaScript have tuples, and what does `as const` do in `accountKeys`?**

> Runtime JavaScript only has regular `Array`s (unlike Python's runtime `tuple`). **Tuples exist only in TypeScript at compile time** — a fixed-length array with an exact type at each index. Without `as const`, TypeScript **widens** `['accounts', 'summary']` to `string[]` (assuming you might `.push()` to it). Adding `as const` locks it to the immutable literal tuple `readonly ['accounts', 'summary']`, preventing accidental mutation and giving TanStack Query exact key types.

**Q14: Why does `POST /api/auth/login` return `"Invalid email or password"` even when an email isn't registered?**

> Returning _"No account found"_ enables **Account Enumeration** (OWASP): attackers can test email lists to discover who has an account in your finance app. Returning the same `401` + `"Invalid email or password"` for both unknown emails and wrong passwords protects user privacy. To prevent typos on signup (like `@gmai.com`), production apps use **Email Verification** (`email_verified = false` + OTP/verification link via Resend/Postmark/SES).

**Q15: When filtering or editing a hierarchical tree in React (like Fin-Folio's `CategoriesPage`), why must you avoid mutating `node.children` directly, and why check for cycles in both the UI and the backend?**

> TanStack Query shares cached object references across components. Mutating `node.children` in place during search filtering would permanently wipe sibling nodes from the cache and break React's shallow reference comparisons. Returning new shallow-copied nodes in `filterCategoryTree` keeps the cache pure. For cycle prevention, hiding `collectDescendantIds(tree, id)` in `CategorySelect` gives instant UX feedback so users never select an invalid parent, while `CategoriesService.assertNoCycle()` on the backend guarantees data integrity against direct API calls or concurrent edits.

**Q16: In TanStack Query, what is cross-feature cache invalidation, and why does `ResponsiveContainer` in Recharts need a parent with an explicit height and `min-w-0`?**

> **Cross-feature cache invalidation** means invalidating query keys from _other_ domains affected by a mutation's side effects — in Fin-Folio, every transaction/transfer mutation invalidates both `transactionKeys.all` (`['transactions']`) and `accountKeys.all` (`['accounts']`) via `Promise.all(...)` because posted transactions atomically change account balances and Net Worth on the backend. For Recharts, `<ResponsiveContainer width="100%" height="100%">` measures its parent via `ResizeObserver`; without an explicit height (e.g., `h-56`), the parent collapses to `0px` and renders nothing, and without `min-w-0` inside a CSS Grid/Flex parent, the SVG can refuse to shrink and trigger horizontal overflow on 360px mobile screens.

**Q17: How do you build an accessible custom progress bar in React when a percentage can exceed 100% (such as an exceeded monthly budget)?**

> Add `role="progressbar"`, `aria-label`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow` clamped to `[0, 100]`, and `aria-valuetext` containing the exact percentage (e.g. `"118.5% used"`). Visually clamp the inner fill `<div>` width with `Math.min(Math.max(percentUsed, 0), 100)` so the bar never overflows its track, while displaying the exact un-clamped `% used` and `"Over by ..."` figures in red (`text-negative`) alongside the bar so both sighted and screen-reader users get accurate over-budget feedback.

**Q18: Why does `new Date('2026-12-10')` cause off-by-one-day bugs in JavaScript, and how do you safely compute calendar-day differences (like "Due in 3d" or "Overdue by 2d")?**

> ECMAScript parses date-only ISO strings (`YYYY-MM-DD`) as **UTC midnight**, so formatting them in a local timezone west of UTC shifts them backward to the previous day, and subtracting local `Date` objects across a Daylight Saving Time transition yields 23-hour or 25-hour days. The safe pattern (used in Fin-Folio's `loan.utils.ts`) is to split `YYYY-MM-DD` into integer `year`, `month`, `day`, convert both the target date and the user's local today `(now.getFullYear(), now.getMonth(), now.getDate())` to UTC midnight via `Date.UTC(...)`, divide the difference by `86_400_000`, and format display dates with `Intl.DateTimeFormat(..., { timeZone: 'UTC' })`.

**Q19: Why do we need to invalidate queries / cache in TanStack Query after a mutation instead of letting the cache sit?**

> TanStack Query stores a snapshot of backend data in browser memory (considered fresh for `staleTime: 30_000`). When you create, edit, or delete something (e.g., logging a ₹5,000 Groceries expense via `POST /api/transactions`), PostgreSQL updates immediately, but the browser's cached copy still holds the old numbers. Without `queryClient.invalidateQueries(...)`, the new expense wouldn't appear, account balances wouldn't change, and budgets would still show old spent totals until a manual page refresh. Invalidation marks affected keys as **stale**, immediately refetches any queries currently on screen, and lazily refetches off-screen queries (like `/budgeting` or `/accounts`) the moment you navigate to them — keeping PostgreSQL + NestJS as the single source of truth.

**Q20: On a multi-widget dashboard (like Fin-Folio's `DashboardPage`), why let each widget call its own TanStack Query hook instead of fetching everything at the page level, and doesn't that cause duplicate API requests?**

> Letting each widget (`DashboardKpiStrip`, `TopSpendingCard`, `BudgetHealthCard`, `UpcomingEmisDashboardCard`, `RecentTransactionsCard`) call its own hook gives **fault isolation and progressive rendering**: each card has its own skeleton and Retry button, so one slow or failing endpoint never blocks or blanks out the rest of the dashboard. It does **not** cause duplicate HTTP requests because TanStack Query deduplicates concurrent subscribers sharing the same `queryKey` (for example, `DashboardPage`, `DashboardKpiStrip`, and `TopSpendingCard` all call `useMonthlySummary(currentMonth)` yet trigger only **one** `GET /api/transactions/summary/monthly` request) — and because `/spending`, `/budgeting`, `/accounts`, and `/debt` reuse those same query keys, navigating from the dashboard to any detail page renders instantly from cache.

**Q21: In production, why does the browser call `https://fin-folio-self.vercel.app/api/...` even though the NestJS backend runs on `https://fin-folio.onrender.com`, and how does that work?**

> This uses a **reverse proxy** configured via `"rewrites"` in `apps/web-app/vercel.json`. The React app (`apiFetch`) calls a relative path (`/api/accounts?includeInactive=true`), so the browser sends the request to Vercel (`fin-folio-self.vercel.app`). Vercel's edge server matches the rewrite rule `"/api/:path*"` → `"https://fin-folio.onrender.com/api/:path*"`, forwards the request (including query parameters, headers, and the `fin_folio_sid` cookie) to Render **server-to-server**, and streams Render's JSON response back to the browser. Unlike a redirect (`301`/`302`), the browser never sees `onrender.com` — it treats the API as **same-origin**, which avoids CORS preflight overhead and lets our `HttpOnly`, `SameSite=Lax`, `Secure` session cookie (`fin_folio_sid`) work reliably across Chrome, Firefox, and Safari/iOS without needing a custom domain. (In local dev, `vite.config.ts`'s `server.proxy` does the exact same job between `localhost:5173` and `localhost:3000`.)

**Q22: Why lift `useAssistantConversation()` into `AppShell` instead of calling it inside `AiAssistantPanel`, and why does a scrollable chat pane inside Flexbox need `min-h-0`?**

> Lifting `useAssistantConversation()` into `AppShell` keeps the `messages` array alive in a shared parent that stays mounted when the user collapses the desktop sidebar, closes/reopens the mobile `Sheet` drawer, or navigates across routes. If state lived inside `AiAssistantPanel`, unmounting the drawer or sidebar would erase the conversation. For layout, Flexbox items default to `min-height: auto`, meaning a growing chat list expands the flex child instead of triggering `overflow-y-auto` and pushes the bottom composer off-screen. Adding `min-h-0` on the flex container and bounding the panel height (`h-[calc(100vh-4rem)]` on desktop, `h-dvh` on mobile `Sheet`) allows the message thread to scroll smoothly while keeping the header and input pinned.

**Q23: In `useAssistantConversation` (`hooks.ts`), what is `requestEpoch = epochRef.current` and what bug does it prevent?**

> `epochRef` is a `useRef(0)` counter that tracks which "conversation generation" (epoch) is currently active. Whenever `sendMessage()` fires an HTTP request, it snapshots `const requestEpoch = epochRef.current` (say, `0`). If the user clicks **Clear** while Gemini is still thinking, `clearMessages()` increments `epochRef.current += 1` (now `1`) and empties `messages`. When the old HTTP request finishes 2 seconds later, `onSuccess` / `onError` checks `if (epochRef.current !== requestEpoch) return;` (`1 !== 0`) and **discards the stale reply** instead of popping a ghost answer from the deleted conversation into the freshly cleared chat. Using `useRef` (not `useState`) ensures the check reads the live mutable value immediately without triggering extra re-renders.

---

## Upcoming Topics (FE-8+)

- **React 19 Rendering Model**: Reconciliation, keys, derived state vs `useEffect` pitfalls.
- **Optimistic Updates vs. Refetch-on-Invalidate**: When to update UI before the server responds vs. waiting for atomic backend calculations (like budgets and loan repayment math).
