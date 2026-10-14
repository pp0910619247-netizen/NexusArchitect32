# ADR 0001 — Knowledge Forge pipeline lives in `packages/backend`

Date: 2026-10-15 · Status: accepted

## Context
Spec §5.3 allows `packages/forge` or `packages/backend` for the item pipeline.
`AGENTS.md` §3 forbids folders outside the prescribed structure
(`apps/*`, `packages/{contracts,backend,indexer,shared}`).

## Decision
Implement the forge pipeline under `packages/backend/src/forge/`.
Prompts live versioned at `packages/backend/src/forge/prompts/`.

## Rationale
- No structure violation; backend already owns the Problem Bank, admin
  injection and the quiz scheduler the pipeline feeds.
- Content generation (LLM calls, budgets, expert review) stays owner-gated;
  only stage contracts, gate checks and the resumable orchestrator ship now.

## Consequences
- A future standalone `packages/forge` needs an `AGENTS.md` §3 amendment.
- Pipeline must never import mobile-only or client-bundle code.
