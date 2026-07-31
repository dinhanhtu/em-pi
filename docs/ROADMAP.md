# em × Pi Integration Roadmap

Three options — we will do all. Option A is the starting point.

---

## Option A — Pi Extension Package ✅ Done

**What:** Package em's SDD pipeline and workspace skills as a Pi npm package (`@em-ai/pi-skills`). Pi handles the agent layer; em's intelligence comes in as skills + a TypeScript extension.

**How it works:**
- Users install Pi, then `pi install npm:@em-ai/pi-skills`
- 11 SDD skills + 5 workspace skills load as Pi slash commands (`/skill:sdd-feature`, etc.)
- `em-workspace` extension auto-detects `.ai-workspace/` and injects project context (constitution, rules) into the session
- `/em` command shows workspace status and skill reference

**Value:** Pi users get the full SDD pipeline without changing their setup. Zero architectural changes to em.

**Status:** Initial package scaffolded at `/home/travis/Develop/em-pi`, branch `em-pi`.

---

## Option B — em Plugin Using Pi as Agent Backend

**What:** em stays the SDLC layer, but instead of shelling out to Claude/Gemini directly, it uses Pi's RPC/SDK mode as the agent execution engine.

**How it works:**
- em's Rust server spawns Pi in `--rpc` mode as a subprocess
- em sends prompts and tools via Pi's RPC protocol
- Pi handles LLM routing (15+ providers), session trees, and real-time steering
- em's RAG, task tracking, and dashboard remain unchanged

**Value:** em becomes provider-agnostic. Gains Pi's session branching, tree-structured history, mid-session model switching, and real-time steering for free.

**Depends on:** Pi's RPC mode stability + a Rust client for Pi's JSON event stream protocol.

**Status:** Planned. Requires wiring `rust-server/` to Pi's RPC API.

---

## Option C — Unified em-pi Product

**What:** A fresh project combining Pi's minimal harness as the core interaction engine with em's project intelligence layer as native Pi extensions.

**How it works:**
- Pi becomes the foundation — handles the agent loop, providers, TUI, session history
- em's RAG (`em index`), codegraph, behavior store, and SDD pipeline become Pi extensions loaded automatically when `.ai-workspace/` is present
- Single install: `npm install -g em-pi` (or `pi install npm:em-pi`)
- Ships as one coherent product: "em's brains + Pi's interface"

**Value:** The strongest integration — no seam between the agent harness and the SDLC layer. Users get provider-agnostic AI + spec-driven development in a single tool.

**Depends on:** Option A (skills already ported) + Option B (Pi as backend proven out).

**Status:** Planned. New repo, built on top of A and B learnings.

---

## Execution Order

```
A (done) → B → C
```

Each option delivers standalone value and de-risks the next:
- A validates that the skill format translates cleanly to Pi
- B validates Pi's RPC layer as a reliable backend for em
- C combines both into a shippable product
