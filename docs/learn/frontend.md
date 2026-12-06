# Frontend (React 19, Vite, TanStack Query) — Notes & Interview Prep

> Living guide for `apps/web-app`. Will be expanded with real Fin-Folio examples as we build Step 4.

## Planned Topics (as we build)

1. **React 19 & Rendering Model**: Virtual DOM, reconciliation, keys, hooks rules, `useEffect` pitfalls vs derived state, lifting state vs context.
2. **Vite & Dev Proxy**: Why Vite is fast (native ESM in dev, Rollup in prod), how Vite's `/api` proxy avoids CORS headaches in local dev.
3. **Server State vs Client State (TanStack Query)**: Caching, stale-while-revalidate, query keys, optimistic updates, cache invalidation after mutations (e.g. creating a transaction invalidates `['accounts']` and `['transactions']`).
4. **Routing & Protected Routes (React Router)**: Client-side routing, nested layouts, redirecting unauthenticated users when `GET /api/auth/me` returns `401`.
5. **Auth on the Frontend**: HTTP-only cookies vs `localStorage` tokens (XSS vs CSRF tradeoffs), `fetch(..., { credentials: 'include' })`.

_(Notes & interview Q&A will be added here as we implement each frontend slice.)_
