# INNOVATION LAB — NexusArchitect32

Date: 2026-10-15 · Rule: testnet-real, AGENTS.md-compliant, no speculation features.
Score: RICE (Reach × Impact × Confidence ÷ Effort, 1–10 scales, effort in person-days mapped 1–10).

## Ideas (10)

| # | Idea | R | I | C | E | RICE | Note |
|---|---|---|---|---|---|---|---|
| 1 | `llms.txt` + JSON index for AI agents (public explorer data) | 8 | 7 | 9 | 2 | 252 | Top 3 → prototype |
| 2 | Natural-language read-only search (allowlisted intents) | 9 | 8 | 8 | 3 | 192 | Top 3 → prototype |
| 3 | SVG discipline co-occurrence graph (snapshot-derived) | 6 | 6 | 9 | 2 | 162 | Top 3 → prototype |
| 4 | AI block explainer (TH/EN, grounded on decoded data only) | 9 | 9 | 5 | 6 | 67.5 | Deferred: needs owner LLM budget + key; endpoint ships `unconfigured` until then |
| 5 | Computerized Adaptive Testing (CAT) with IRT | 6 | 8 | 4 | 8 | 24 | Deferred: needs calibrated bank (OMEGA content) |
| 6 | W3C Verifiable Credentials per tier | 5 | 7 | 4 | 7 | 20 | Deferred: needs issuer keys + holder UX (C10) |
| 7 | Living benchmark rotation (scheduled set rollover) | 7 | 9 | 3 | 9 | 21 | Deferred: needs forge content flow + scheduler ADR |
| 8 | Model-vs-human frontier-gap dashboard | 7 | 8 | 3 | 7 | 24 | Deferred: needs evaluation harness data (5.5) |
| 9 | Agentic track (code-execution items) | 5 | 8 | 3 | 9 | 13.3 | Deferred: needs sandbox + CSAI/ENG items |
| 10 | Thai frontier track (expert-translated bank) | 8 | 8 | 3 | 9 | 21.3 | Deferred: needs translators + reviewers (owner) |
| 11 | Winner-margin (“how fast”) timeline per miner | 5 | 5 | 8 | 3 | 66.7 | Backlog: needs `winnerAnsweredAt` coverage in snapshots |
| 12 | Commitment verifier widget (hash(answer‖salt) checker) | 6 | 6 | 9 | 2 | 162 | Backlog candidate (client-side, no secrets) |

RICE = R·I·C / E. Top 3 by score among shippable-now: #1, #2, #3.

## Prototype flags
`apps/nex32scan/src/lib/lab.ts` → `labFlags()` reads `NEX_LAB_*` env
(`llmsTxt`, `nlSearch`, `disciplineGraph`; default ON in development,
explicit opt-in in production). Each prototype checks its flag and renders
nothing when off — no dead UI, no mocks reported as done (C7).
