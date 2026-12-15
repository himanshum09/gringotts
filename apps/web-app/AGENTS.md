# Fin-Folio Web - React Frontend

## Overview

This is the React 19 frontend application for Fin-Folio, built with Vite 8, Tailwind CSS v4, `shadcn/ui` (Radix UI primitives), React Router, and TanStack Query.

## Structure

```
components.json                        # shadcn/ui CLI config (new-york, Tailwind v4, @/* aliases)
src/
├── main.tsx                           # React entry point (StrictMode, root mount)
├── App.tsx                            # QueryClientProvider + BrowserRouter + route tree
├── index.css                          # Tailwind CSS v4 + tw-animate-css + dark @theme inline tokens
├── lib/
│   ├── api-client.ts                  # Typed apiFetch<T>() wrapper, ApiError, checkApiHealth()
│   ├── format.ts                      # formatCurrency() via Intl.NumberFormat with fallback
│   ├── query-client.ts                # Shared TanStack QueryClient (staleTime, smart retry)
│   └── utils.ts                       # cn() helper (clsx + tailwind-merge)
├── components/
│   ├── ui/                            # Copy-owned shadcn/ui primitives (Radix + cva + Tailwind)
│   │   ├── badge.tsx
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── dialog.tsx
│   │   ├── dropdown-menu.tsx
│   │   ├── input.tsx
│   │   ├── label.tsx
│   │   ├── select.tsx
│   │   ├── separator.tsx
│   │   └── sheet.tsx
│   └── layout/
│       ├── AppShell.tsx               # Mobile-first shell: Sheet nav/AI drawers + user menu/Sign out (< lg), docked AI sidebar + user dropdown (lg+), <Outlet />
│       └── PagePlaceholder.tsx        # Shared placeholder layout for upcoming milestones
├── features/
│   ├── accounts/
│   │   ├── accounts.types.ts          # FinancialAccount, AccountType, payloads, Net Worth summary types + metadata
│   │   ├── accounts.api.ts            # listAccounts, getAccountsSummary, createAccount, updateAccount, archiveAccount
│   │   ├── useAccounts.ts             # accountKeys, useAccounts, useAccountsSummary, create/update/archive mutations (also invalidates loanKeys.all)
│   │   ├── NetWorthSummary.tsx        # Multi-currency Net Worth / Assets / Liabilities KPI cards
│   │   ├── AccountCard.tsx            # Dark-theme account card w/ balance, credit limit, Edit/Archive/Restore actions
│   │   ├── AccountFormDialog.tsx      # Accessible Dialog for Create & Edit account matching backend Zod rules
│   │   └── ArchiveAccountDialog.tsx   # Soft-archive confirmation Dialog (isActive = false)
│   ├── assistant/
│   │   ├── types.ts                   # AssistantStatusResponse, AssistantToolUsage, AssistantChatRequest/Response, ChatMessage
│   │   ├── api.ts                     # getAssistantStatus (GET /api/assistant/status), sendAssistantMessage (POST /api/assistant/chat)
│   │   ├── hooks.ts                   # assistantKeys, useAssistantStatus, useAssistantChat, useAssistantConversation (optimistic bubbles + 12-msg history)
│   │   └── components/
│   │       └── AiAssistantPanel.tsx   # Mobile-first AI chat UI (status pill, setup banner, sample prompts, bold/bullet formatting, tool chips, auto-scroll)
│   ├── auth/
│   │   ├── auth.types.ts              # AuthUser, LoginRequest, RegisterRequest, AuthRedirectState
│   │   ├── auth.api.ts                # getCurrentUser (401 -> null), login, register, logout via apiFetch
│   │   ├── useAuth.ts                 # authKeys, useCurrentUser, useLogin, useRegister, useLogout (clears QueryClient)
│   │   ├── AuthLoadingScreen.tsx      # Centered dark-theme loading state while verifying session
│   │   ├── ProtectedRoute.tsx         # Guards private routes; redirects unauthenticated users to /login w/ from state
│   │   └── PublicOnlyRoute.tsx        # Guards /login & /register; redirects signed-in users to from or /
│   ├── budgets/
│   │   ├── budgets.types.ts           # BudgetPeriodType, BudgetStatus, BudgetProgressItem, BudgetsSummaryResponse (incl. eventBudgets), CRUD payloads
│   │   ├── budgets.api.ts             # listBudgets, listEventBudgets, getBudgetsSummary, createBudget, updateBudget, deleteBudget
│   │   ├── useBudgets.ts              # budgetKeys, useBudgets, useEventBudgets, useBudgetsSummary, create/update/delete mutations
│   │   ├── budget.utils.ts            # Timezone-safe formatDateRangeLabel, formatIsoDateShort, getEventBudgetLifecycle (active/upcoming/ended)
│   │   ├── BudgetSummaryCards.tsx     # Multi-currency KPI strip (Total Budgeted, Total Spent, Remaining/Over Budget, Health Breakdown)
│   │   ├── BudgetCard.tsx             # Dark-theme card for monthly & event budgets (lifecycle badge, date range, ARIA progress bar, Edit/Delete)
│   │   ├── BudgetFormDialog.tsx       # Keyed Create/Edit Dialog w/ Monthly vs Event/Multi-Month toggle, custom date-range editing & 409 banner
│   │   └── DeleteBudgetDialog.tsx     # Confirmation Dialog for monthly & event budgets explaining transactions remain untouched
│   ├── categories/
│   │   ├── categories.types.ts        # Category, CategoryTreeNode, CategoryScope, Create/Update payloads
│   │   ├── categories.api.ts          # listCategoriesTree, listCategoriesFlat, createCategory, updateCategory, deleteCategory
│   │   ├── useCategories.ts           # categoryKeys, useCategoriesTree, useCategoriesFlat, create/update/delete mutations
│   │   ├── category.utils.ts          # flattenCategoryTree, collectDescendantIds, filterCategoryTree, countCategories
│   │   ├── CategorySelect.tsx         # Reusable indented hierarchical category Select (supports excludeIds, emptyOptionLabel)
│   │   ├── CategoryTreeItem.tsx       # Recursive mobile-first tree node (System lock badge, Add subcategory, custom Edit/Delete)
│   │   ├── CategoryFormDialog.tsx     # Keyed Create/Edit category Dialog w/ cycle-safe parent CategorySelect & color swatches
│   │   └── DeleteCategoryDialog.tsx   # Confirmation Dialog explaining ON DELETE SET NULL for subcategories & transactions
│   ├── dashboard/
│   │   ├── DashboardKpiStrip.tsx      # 4-card KPI strip (Net Worth, Monthly Income, Monthly Expenses, Net Savings + Savings Rate) w/ independent loading/error
│   │   ├── TopSpendingCard.tsx        # Current-month Recharts donut chart + ranked top-5 expense categories + /spending link
│   │   ├── BudgetHealthCard.tsx       # Status summary badges + top-4 urgency-sorted monthly budgets & active event budgets w/ ARIA progress bars + /budgeting link
│   │   ├── UpcomingEmisDashboardCard.tsx # Outstanding debt & monthly EMI totals + next 4 upcomingDues w/ getEmiDueStatus badges + /debt link
│   │   └── RecentTransactionsCard.tsx # Latest 6 transactions w/ account/category metadata, transfer badges, signed amounts + /spending link
│   ├── loans/
│   │   ├── loans.types.ts             # LoanItem, CurrencyLoanSummary, UpcomingLoanDue, LoanSummaryResponse, CRUD payloads
│   │   ├── loans.api.ts               # listLoans, getLoansSummary, createLoan, updateLoan, deleteLoan
│   │   ├── useLoans.ts                # loanKeys, useLoans, useLoansSummary, create/update/delete mutations
│   │   ├── loan.utils.ts              # Timezone-safe YYYY-MM-DD calendar date parsing, getEmiDueStatus, formatShortCalendarDate
│   │   ├── LoanSummaryCards.tsx       # Multi-currency KPI strip (Outstanding Debt, Monthly EMI, Principal Paid Off, Active Loans)
│   │   ├── UpcomingEmisCard.tsx       # Chronological upcoming EMI schedule w/ overdue/due-soon/upcoming badges
│   │   ├── LoanCard.tsx               # Dark-theme loan card w/ interest/tenure, EMI due badge, ARIA repayment bar, principal breakdown
│   │   ├── LoanFormDialog.tsx         # Keyed Attach/Edit loan details Dialog (unlinked loan-account picker, .strict() diff-only PATCH)
│   │   └── DeleteLoanDialog.tsx       # Confirmation Dialog explaining underlying financial_accounts row & transactions stay intact
│   └── transactions/
│       ├── transactions.types.ts      # Transaction, TransactionFilters, MonthlySummaryResponse, CRUD & transfer payloads
│       ├── transactions.api.ts        # listTransactions, getMonthlySummary, createTransaction, createTransfer, updateTransaction, deleteTransaction
│       ├── useTransactions.ts         # transactionKeys, queries & mutations (4-way invalidation: transactionKeys + accountKeys + budgetKeys + loanKeys)
│       ├── transaction.utils.ts       # getCurrentMonthKey, shiftMonthKey, formatMonthLabel
│       ├── MonthlyOverviewSection.tsx # Month picker, multi-currency KPIs, Recharts category donut chart + ranked legend
│       ├── TransactionFormDialog.tsx  # Keyed Add/Edit transaction Dialog (.strict() PATCH, transfer leg sync guard)
│       ├── TransferFormDialog.tsx     # Keyed own-account transfer Dialog w/ same-currency validation
│       ├── DeleteTransactionDialog.tsx # Confirmation Dialog explaining posted balance reversal & paired transfer deletion
│       └── TransactionList.tsx        # Responsive ledger: mobile stacked cards (< md), desktop dark table (md+), pagination
└── pages/
    ├── LoginPage.tsx                  # /login (mobile-first dark card, validation, ApiError banner)
    ├── RegisterPage.tsx               # /register (email, password 8–128 chars, confirm password check)
    ├── DashboardPage.tsx              # / (Unified overview: greeting, currency switcher, onboarding card, KPIs, Top Spending, Budget Health, EMIs, Recent Transactions, quick Add Transaction)
    ├── SpendingPage.tsx               # /spending (Monthly overview + Recharts breakdown, responsive filter bar, CRUD & transfer ledger)
    ├── BudgetingPage.tsx              # /budgeting (Month navigator, multi-currency KPIs, Overall/Category monthly cards, Event & Multi-Month section, CRUD dialogs)
    ├── DebtPage.tsx                   # /debt (Multi-currency debt KPIs, upcoming EMIs, loan cards w/ repayment progress, Show archived, CRUD dialogs)
    ├── AccountsPage.tsx               # /accounts (Net Worth summary, Assets vs Liabilities cards, create/edit/archive/restore)
    ├── CategoriesPage.tsx             # /categories (Summary stats, All/System/Custom scope filter, live search, recursive tree)
    └── NotFoundPage.tsx               # * (404)
public/                                # Static assets served as-is
index.html                             # HTML entry point (dark theme class + title)
```

## Key Patterns

- **Path Alias**: `@/*` maps to `./src/*` in `vite.config.ts`, `tsconfig.json`, and `tsconfig.app.json`.
- **UI Components (`shadcn/ui`)**: Copy-owned components live in `src/components/ui/` (configured via `components.json` for Tailwind v4 + `new-york` style + `lucide-react` icons). Combine conditional Tailwind classes with `cn()` from `src/lib/utils.ts` (`clsx` + `tailwind-merge`). Add new primitives via `pnpm dlx shadcn@latest add <component>` or by hand following the same React 19 pattern.
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`) + `tw-animate-css` with semantic dark-theme variables mapped in `@theme inline` (`src/index.css`) onto Fin-Folio's dark navy/indigo palette (`bg-background`, `bg-card`, `text-primary`, `border-border`, plus domain tokens `text-positive`, `text-warning`, `text-negative`).
- **HTTP Client (`src/lib/api-client.ts`)**: Always use `apiFetch<T>(path, options)` instead of raw `fetch`. It always passes `credentials: 'include'` (so the browser attaches the `HttpOnly` `fin_folio_sid` session cookie), auto-serializes JSON request bodies, handles `204 No Content`, and throws typed `ApiError` (`status`, `message`, `details`) on non-2xx NestJS error responses.
- **Server State vs UI State**: Use TanStack Query (`useQuery`, `useMutation`) with the shared `queryClient` (`src/lib/query-client.ts`) for all backend API data. Use React `useState` for purely local UI state (e.g., `aiSidebarOpen`, `mobileNavOpen`, `mobileAiOpen`).
- **Routing & Auth Guards (`react-router` + `features/auth/`)**: Public auth routes (`/login`, `/register`) sit inside `<Route element={<PublicOnlyRoute />}>`; all private app routes sit inside `<Route element={<ProtectedRoute />}>` → `<Route element={<AppShell />}>`. Session state comes from `useCurrentUser()` (`GET /api/auth/me`, mapping `401` to `null`), and `useLogout()` runs `queryClient.clear()` followed by `queryClient.setQueryData(authKeys.me, null)` so zero cached private finance data persists across sessions.
- **Dev Proxy (`vite.config.ts`)**: Requests to `/api/*` and `/health` are proxied to `process.env.VITE_API_TARGET ?? 'http://localhost:3000'` (`apps/core`) with `changeOrigin: true` so cookies stay same-origin in local development.

## Mobile-First & Responsive Design

Every screen and component in `apps/web-app` must follow a **mobile-first** workflow (write base styles for 360px phones, then layer `sm:`, `md:`, `lg:` enhancements):

- **360px baseline**: Zero unintended horizontal overflow (`overflow-x-clip`, `min-w-0` on flex children, responsive padding like `px-4 py-6 sm:px-6 lg:px-8`).
- **Navigation & AI Sidebar**: On `< lg` viewports, `AppShell` renders a compact `h-14` header with a menu trigger opening a left `Sheet` drawer (nav links + live `/health` status `Badge`) and an AI trigger opening a right `Sheet` drawer. On `lg+`, nav links render inline and the AI panel docks as a collapsible left sidebar.
- **Touch targets & dense data**: Keep interactive buttons/links comfortably tappable on mobile, and stack multi-column forms or dense financial tables into mobile cards on small viewports.

## Build Pipeline

Vite handles bundling. TypeScript is used for type-checking only (`noEmit: true` in tsconfig).

```bash
pnpm run dev        # Vite dev server with HMR + /api & /health proxy to apps/core:3000
pnpm run build      # tsc -b (type check) + vite build (production bundle)
pnpm run typecheck  # tsc -b
pnpm run lint       # eslint .
pnpm run preview    # Preview the production build locally
```

## Configuration

- TypeScript extends `@fin-folio/tsconfig/react.json` (`erasableSyntaxOnly: true` — avoid TS constructor parameter properties)
- ESLint extends `@fin-folio/eslint-config/react.mjs` with React Hooks and React Refresh plugins
- Vite 8 config in `vite.config.ts` with `@vitejs/plugin-react-swc` and `@tailwindcss/vite`
