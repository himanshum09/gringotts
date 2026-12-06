# Fin-Folio — Learning & Interview Prep Notes

> Living revision notes built alongside Fin-Folio, grounded in **real code from this repo**.
> Every session that introduces a new pattern or feature updates the relevant file here.

## Study Guides

| Guide                        | Scope                                                              | Status                                          |
| ---------------------------- | ------------------------------------------------------------------ | ----------------------------------------------- |
| [docker.md](./docker.md)     | Containers, images, volumes, ports, Compose, OrbStack vs native DB | Active (seeded with `docker-compose.yml`)       |
| [nestjs.md](./nestjs.md)     | Modules, DI, `forRootAsync`, Pipes/Guards/Filters, lifecycle, auth | Active (seeded with Step 1 bootstrap)           |
| [frontend.md](./frontend.md) | React 19, Vite, Router, TanStack Query, cookies/CORS, state        | Ready — expands in Step 4                       |
| [llm-ai.md](./llm-ai.md)     | LLM Tool-Use (Function Calling) vs RAG, `pgvector`, safety         | Active (architecture ready — expands in Step 5) |

## Quick Clarifications

- **NestJS vs Next.js**: Fin-Folio's backend (`apps/core`) uses **NestJS** (Node.js/TypeScript backend framework inspired by Angular's DI & modular architecture). The frontend (`apps/web-app`) uses **React 19 + Vite** (SPA), not Next.js.
- **Docker boundary**: Docker (via OrbStack) runs **only external infrastructure** (PostgreSQL for now; Redis/queues later if needed). Dev/test/prod app servers run independently outside Docker.
