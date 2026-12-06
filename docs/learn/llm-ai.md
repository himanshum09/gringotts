# LLM Engineering (Tool-Use & RAG) — Notes & Interview Prep

> Living guide for Fin-Folio's AI Finance Copilot (Step 5).

## 1. Tool-Use (Function Calling) vs RAG

| Dimension         | Tool-Use (Function Calling)                                                                               | RAG (Retrieval-Augmented Generation)                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Best for**      | Structured data, exact math/SQL, live state, taking actions                                               | Unstructured text (PDFs, statements, notes, docs, policies)                                        |
| **How it works**  | Model outputs structured JSON `{ name, args }` → backend runs code/SQL → feeds exact result back to model | Chunk docs → embed into vectors → similarity search (`pgvector`) → inject top-k chunks into prompt |
| **Fin-Folio fit** | _"How much did I spend on food in Nov?"_, _"What's my net worth?"_, _"Log ₹450 coffee"_                   | _"Find receipts mentioning warranty"_, Q&A over uploaded bank statements                           |

### Why Tool-Use First for Fin-Folio

LLMs are bad at arithmetic and cannot reliably sum 500 transactions from raw text chunks. With Tool-Use, **PostgreSQL does the exact math** via user-scoped service methods, and the LLM translates between natural language and structured tool calls.

## 2. How an Agentic Tool-Use Loop Works

1. User sends a message (`POST /api/assistant/chat`).
2. Backend sends system prompt + conversation history + **tool schemas** (name, description, JSON Schema / Zod parameters) to the LLM.
3. LLM either returns:
   - **Final text answer**, OR
   - **Tool call(s)** (e.g. `spending_by_category({ from: '2026-11-01', to: '2026-11-30' })`).
4. Backend **validates args**, enforces **user scoping** (`userId` from session — NEVER trusted from the LLM!), executes the service, and appends the tool result message.
5. Repeat until the LLM produces a final answer (with a `maxIterations` cap, e.g. 5, to prevent infinite loops).

## 3. How RAG Works (Core Pipeline)

1. **Ingestion (offline/upload)**: Parse document → split into overlapping chunks (e.g. 300–500 tokens) → generate embeddings (dense float vectors) → store in vector DB (e.g. Postgres + `pgvector` with HNSW index).
2. **Retrieval (query time)**: Embed user query → top-k cosine similarity search (optionally **hybrid search**: BM25 keyword + vector + reranker).
3. **Generation**: Stuff retrieved chunks into the prompt with instructions to cite sources and admit when context is insufficient.

## 4. Security & Production Guardrails

- **Tenant isolation**: Always inject `userId` from the authenticated session inside tool handlers — never let the LLM pass `userId` as a tool parameter.
- **Prompt injection**: Untrusted text (like a transaction merchant description) can contain instructions trying to hijack the LLM. Never auto-execute destructive mutations without confirmation (or return a _draft_ transaction for the user to approve).
- **Cost & latency controls**: Cap tool-loop steps, limit returned rows, and stream responses where possible.

## 5. Interview Q&A

- **When would you choose Tool-Use over RAG (or combine both)?**
  Use Tool-Use when data is structured/relational, requires aggregations/filtering, or needs actions. Use RAG for unstructured knowledge bases. In production, **Agentic RAG** combines both: retrieval itself is exposed as a tool the model decides when to call.
- **Why not put all user transactions in the prompt?**
  Context limits, high token cost, latency, and poor LLM arithmetic accuracy. SQL aggregation via a tool returns 10 lines of exact numbers in milliseconds.
- **How do you evaluate a RAG or Tool-Use system?**
  - _RAG_: Retrieval metrics (Recall@k, MRR) + generation metrics (faithfulness/groundedness, answer relevance).
  - _Tool-Use_: Tool selection accuracy, argument validity (schema adherence), end-to-end task completion, and hallucination rate on golden test prompts.

_(Real Fin-Folio tool implementations & prompts will be added here in Step 5.)_
