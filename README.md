# @em-ai/pi-skills

> AI Workspace (em) SDD pipeline and workspace skills for [Pi](https://pi.dev/) coding agent.

Brings the full **Spec-Driven Development (SDD)** pipeline from [AI Workspace](https://github.com/travisdinh/ai-workspace) into Pi — and lets em use Pi as its execution engine. Two directions, one package.

## What's included

### SDD Pipeline Skills

| Skill | Command | What it does |
|---|---|---|
| sdd-workflow | `/skill:sdd-workflow` | Full pipeline: intake → clarify → specify → plan → tasks → implement → review |
| sdd-intake | `/skill:sdd-intake` | Readiness gate — are your requirements detailed enough? |
| sdd-clarify | `/skill:sdd-clarify` | Extract every ambiguity before writing the spec |
| sdd-feature | `/skill:sdd-feature` | Gated chain: specify → plan → tasks (stops before implement) |
| sdd-specify | `/skill:sdd-specify` | Generate spec with user stories and acceptance criteria |
| sdd-plan | `/skill:sdd-plan` | Technical implementation plan with architecture |
| sdd-tasks | `/skill:sdd-tasks` | Decompose plan into granular task checklist |
| sdd-implement | `/skill:sdd-implement` | Execute tasks with lint/security gates and per-task commits |
| sdd-validate | `/skill:sdd-validate` | Phase-artifact quality gate |
| sdd-review | `/skill:sdd-review` | Review changes against spec |
| sdd-fix | `/skill:sdd-fix` | Diagnose and fix bugs with root cause analysis |

### Workspace Utility Skills

| Skill | Command | What it does |
|---|---|---|
| ws-autopilot | `/skill:ws-autopilot` | Sequential auto-pilot loop — implement all todo features one at a time |
| ws-autopilot-parallel | `/skill:ws-autopilot-parallel` | Parallel auto-pilot — one `pi-subagents` subagent per feature, worktree-isolated |
| ws-commit | `/skill:ws-commit` | Conventional commit message |
| ws-review | `/skill:ws-review` | Review staged changes |
| ws-lint | `/skill:ws-lint` | Format + lint for Rust/TS/Python/Go/Deno |
| ws-security | `/skill:ws-security` | OWASP Top 10 security scan |
| ws-daily | `/skill:ws-daily` | Daily summary and next steps |

### Extension

The included `em-workspace` extension:
- Detects `.ai-workspace/` in the current directory on session start
- Injects project constitution and code quality rules as session context
- Adds `/em` command for workspace status and skill reference

## Installation

```bash
# Project-level install
pi install npm:@em-ai/pi-skills -l

# Or from source
pi install /path/to/em-pi
```

## Requirements

The SDD skills work best with the `em` CLI installed:

```bash
# Download from https://github.com/travisdinh/ai-workspace/releases
# or build from source:
cargo install --git https://github.com/travisdinh/ai-workspace
```

Skills degrade gracefully without `em` — they fall back to manual validation steps.

## Provider Setup

### Option 1 — Anthropic API key (simplest)

```bash
export ANTHROPIC_API_KEY=sk-ant-...
pi --provider anthropic --model claude-sonnet-4-6
```

### Option 2 — LiteLLM gateway (recommended for teams)

If you have a LiteLLM proxy fronting Bedrock, Azure, or any other backend, add it as a custom provider in `~/.pi/agent/models.json`:

```json
{
  "providers": {
    "litellm": {
      "baseUrl": "https://your-litellm-proxy.example.com/v1",
      "api": "openai-completions",
      "apiKey": "sk-your-litellm-master-key",
      "compat": {
        "supportsDeveloperRole": false,
        "supportsReasoningEffort": false
      },
      "models": [
        {
          "id": "claude-sonnet-4-6",
          "name": "Claude Sonnet 4.6 (via LiteLLM)",
          "input": ["text"],
          "contextWindow": 200000,
          "maxTokens": 8192
        },
        {
          "id": "claude-haiku-4-5",
          "name": "Claude Haiku 4.5 (via LiteLLM)",
          "input": ["text"],
          "contextWindow": 200000,
          "maxTokens": 8192
        }
      ]
    }
  }
}
```

Then run Pi with:

```bash
pi --provider litellm --model claude-sonnet-4-6
```

> `compat.supportsDeveloperRole: false` is required — Claude served via an OpenAI-compatible endpoint does not accept the `developer` role Pi uses for reasoning-capable models.

### Option 3 — AWS Bedrock directly

Pi supports Bedrock via the `openai-completions` API with the Bedrock endpoint. Add it to `models.json` the same way as LiteLLM, using your Bedrock endpoint URL and SigV4 credentials via environment variables (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`).

## Pi as em's execution engine

em can use Pi in `--mode rpc` as a drop-in replacement for Claude Code — Pi handles all LLM calls while em tracks task state, specs, and artifacts.

```
em orchestrate <slug>
  └─ run_pi_rpc()
       └─ pi --mode rpc --no-extensions [--provider P] [--model M]
            stdin  ──► {"type":"prompt","message":"..."}
            stdout ◄─  {"type":"agent_end","messages":[...]}
```

### Via em orchestrator (server mode)

```bash
# Use Pi instead of Claude Code for all orchestrated features
AI_CLI_CMD=pi PI_PROVIDER=anthropic em orchestrate 045-my-feature

# Or set it permanently
em settings set model cli-pi
export PI_PROVIDER=litellm
export PI_MODEL=claude-sonnet-4-6
```

### Via RPC bridge (CI / scripts, no em server needed)

`bridge/em-pi-bridge.mjs` is a Node.js script that reads em's task list and drives Pi directly — no em server required:

```bash
# Implement a feature via Pi (reads em tasks, drives Pi over RPC, writes completions back)
node bridge/em-pi-bridge.mjs 045-my-feature --provider anthropic --model claude-sonnet-4-6

# Check orchestration status
node bridge/em-pi-bridge.mjs --status
```

### Environment variables

| Variable | Default | Description |
|---|---|---|
| `AI_CLI_CMD=pi` | `claude` | Use Pi runner in em orchestrate |
| `PI_PROVIDER` | (Pi's default) | Provider name passed via `--provider` |
| `PI_MODEL` | (Pi's default) | Model id passed via `--model` |
| `PI_MCP_CONFIG` | `<project>/.mcp.json` | MCP config path; auto-passed to Pi if it exists |

### Smoke test

```bash
(sleep 1; echo '{"type":"prompt","message":"Reply with PONG"}'; sleep 10) \
  | pi --mode rpc --no-session --no-extensions
```

See [docs/option-b-rpc-setup.md](docs/option-b-rpc-setup.md) for full setup instructions.

## Multi-agent features (optional)

Install optional peer packages to unlock parallel and crew-based workflows:

```bash
# Parallel subagents (ws-autopilot-parallel)
pi install npm:pi-subagents -g

# Worktree isolation + cost accounting
pi install npm:@quintinshaw/pi-dynamic-workflows -g

# Crew-based pipeline (spec → implement → review in separate agents)
pi install npm:pi-crew -g
```

### Parallel auto-pilot

```bash
# Run all todo features in parallel (up to 3 concurrent subagents)
/skill:ws-autopilot-parallel

# Limit concurrency and target specific features
/skill:ws-autopilot-parallel 045-my-feature --limit 2
```

Falls back to sequential `ws-autopilot` if `pi-subagents` is not installed.

### SDD crew pipeline

`pi-crew.json` defines a 4-member crew for the full SDD pipeline:

| Member | Stage | Isolation |
|---|---|---|
| Planner | clarify → specify → plan → tasks | shared session |
| Implementer | implement tasks | worktree-isolated |
| Reviewer | review + security gate | shared session |
| Auditor | post-merge behavior audit | fresh isolated session |

```bash
# After installing pi-crew globally:
pi crew run em-sdd 045-my-feature
```

## Integration map

```
Pi (agent harness)          em (SDLC layer)
────────────────            ───────────────
Multi-provider LLM    +     SDD pipeline skills
Session trees         +     specs/ artifacts
Real-time steering    +     task tracking
TUI interface         +     RAG context (em index)
pi-subagents          +     ws-autopilot-parallel (parallel feature implementation)
pi-crew               +     pi-crew.json (spec → implement → review pipeline)
Pi --mode rpc         +     em-pi-bridge.mjs (CI / scripted pipelines)
Pi --mode rpc         +     em orchestrate --model cli-pi (native Rust runner)
```

## DAG pipeline (`pipeline.json`)

The complete unified product: Pi as the interaction harness, em's SDD pipeline as
a 9-stage DAG, and project-hub MCP as the shared context bus for all agents.

```
pipeline.json  ──►  /pipeline run <slug>  ──►  per-stage Pi sessions
                                                     │
                          .mcp.json (shared) ◄───────┘
                          project-hub MCP
                          ├── task state (lifecycle.db)
                          ├── specs/ artifacts
                          ├── RAG index (search_project)
                          └── behavior store (query_behaviors)
```

Each stage runs in an isolated Pi session with the right isolation level:
- `shared` — same session context (planning stages)
- `worktree` — git-worktree-isolated (implement)
- `fresh` — brand-new session, no history (auditor)

```bash
# Run the full 9-stage SDD pipeline for a feature
/pipeline run 045-my-feature

# Resume after a gate failure
/pipeline run 045-my-feature --from implement

# Run just one stage
/pipeline run 045-my-feature --only review

# Inspect the DAG
/pipeline list
```

See `pipeline.json` for the full stage graph and `AGENTS.md` for role constraints.
## Roadmap

- **Pi as em skills package** ✅
  - parallel auto-pilot via `pi-subagents` ✅
  - crew pipeline via `pi-crew` ✅
- **Pi as em's execution engine** ✅
  - `cli-pi` Rust runner in em orchestrator ✅
  - `em-pi-bridge.mjs` Node.js bridge for CI/scripts ✅
  - setup guide: `docs/option-b-rpc-setup.md` ✅
- **DAG pipeline** ✅
  - `pipeline.json` — 9-stage SDD DAG with typed isolation and gate fields ✅
  - `pipeline.schema.json` — JSON Schema for the DAG format ✅
  - `extensions/em-pipeline.ts` — `/pipeline run|list` command driving the DAG ✅
  - `AGENTS.md` — shared context bus, role constraints, cross-agent rules ✅

## License

MIT
