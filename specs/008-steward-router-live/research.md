# Research — 008 steward router live slice

Compared approaches for putting the trained 135 M router behind the phone's paneless send box.

## Approaches

| # | Approach | Verdict |
|---|----------|---------|
| A | Synchronous dashboard route (`POST /api/router`) that snapshots the world, calls `llama-server /completion` with the per-message grammar, validates via `parseDecision`, returns a proposal | **Chosen.** p50 0.2–0.4 s (docs measured, CPU 8 threads) fits a single HTTP turn; reuses every existing piece (`askModel`, `grammarFor`, `buildShown`, `parseDecision`); the budget + single-flight rules make degradation trivial |
| B | Job-style like `mobile/steward.ts` (POST → poll `/api/steward/<id>`) | REJECTED: jobs exist because omp calls take 5–90 s; a sub-second answer polling for is UI latency for no gain |
| C | Proxy the phone straight to :11436 (dashboard pass-through, client builds the prompt) | REJECTED: leaks the model port and the whole world snapshot to every client, no token gate, no collection rows, grammar/token assembly duplicated in two clients |
| D | In-process inference (node-llama-cpp binding inside the dashboard) | REJECTED: native dep in a Bun service; `llama-router.service` already supervises the model on this host (C-1 resolved: host owns the server) |
| E | OpenAI-compatible `/v1/chat/completions` with `guided_json` instead of `/completion` + GBNF | REJECTED for v1: `model/steward/llama.ts` and the training contract already speak `/completion` with a per-request grammar; a chat-completions shim adds a template layer that could drift from the trained prompt format |

## Library facts checked (against the repo's own harness, not memory)

- llama-server serves `/completion` with `grammar`, `temperature`, `n_predict`, `cache_prompt`
  (`model/steward/llama.ts:13-18`) and `/health` is the cheap up/down probe (used live today).
- Grammar limits ids to the shown snapshot (`model/steward/grammar.ts`), so inventing targets is a
  parse problem, not a safety problem — validation stays in `parseDecision` regardless.
- `askModel` takes an injectable `post` (5th arg) → an `AbortSignal`-bound fetch wrapper gives the
  1.5 s budget with no change to `model/steward/llama.ts`.

## External references

No new dependency is needed for any approach (Web Crypto/fetch already present). Web search
skipped deliberately: the integration surface is this repo's own harness contract; nothing
standard beyond it applies. (research: internal sources)
