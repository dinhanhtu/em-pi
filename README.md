# @em-ai/pi-skills

> Earth Mind (em) SDD pipeline and workspace skills for [Pi](https://pi.dev/) coding agent.

Brings the full **Spec-Driven Development (SDD)** pipeline from [Earth Mind](https://github.com/travisdinh/ai-workspace) into Pi — and lets em use Pi as its execution engine. Two directions, one package.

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

### Extensions

Extensions shipping with the package:

| Extension | What it does |
|---|---|
| `em-workspace` | Detects `.em-sdd/` (or legacy `.ai-workspace/`), injects constitution + code-quality rules, `/em` tools status command |
| `em-designer` | UI/UX workflow via `omp-designer` v5 — anti-slop direction, conditional design skills, layout & screenshot QA (`/designer`) |
| `em-snapcompact` | Replaces LLM summarisation with local bitmap-frame context compression (zero API cost) |
| `em-autocompact` | Compacts a bloated session at open and mid-session, and logs what each compaction bought (`~/.local/state/em-pi/compaction.jsonl`) |
| `em-mnemopi` | Persistent SQLite project memory for upstream pi — recall prior decisions across sessions (`/memory`); omp has its own, so it stays out of omp |
| `em-ttsr` | Generates Pi TTSR stream rules from `behaviors.json` at implement-session start (`/ttsr-status`) |
| `em-bedrock` | Auto-registers AWS Bedrock as a Pi provider when credentials are detected (`/bedrock`) |

#### em-snapcompact

Hooks Pi's compaction pipeline and rasterises discarded history into dense PNG frames that vision models read back directly. No LLM call, no API key, no latency beyond rendering. Provider-aware shape selection (Anthropic `11on16-bw`, Google `8on22-bw @2048`, OpenAI `8on22-bw`) drawn from omp's SQuAD evals.

```bash
# Install the native renderer
pi install npm:@oh-my-pi/snapcompact -g

# Check status and frame shape
/snapcompact

# Disable per-session
EM_SNAPCOMPACT=0 pi ...
```

#### em-mnemopi

Gives upstream Pi agents SQLite memory that persists between sessions, scoped per project. Injects a compact recall summary at session start: once per session, newest facts first, capped at about 500 tokens. On omp the extension does nothing: omp's own mnemopi backend and `/memory` command do this job. The `sdd-implement` skill calls `retain()` after each task to build up a project knowledge base.

```bash
# Install
pi install npm:@oh-my-pi/pi-mnemopi -g

# Commands
/memory recall <query>   # search project memory
/memory stats            # db stats
/memory clear            # wipe project memory

# Disable per-session
EM_MNEMOPI=0 pi ...
```

#### em-ttsr

At `sdd-implement` session start, reads `specs/{slug}/behaviors.json` and writes `.omp/RULES.md` with Pi TTSR stream rules derived from `enforcement: "strict"` and `enforcement: "guard"` behaviors. When the model's output starts to violate a rule, Pi aborts the stream mid-token, injects the rule as a system reminder, and retries — no context tax on every turn.

```bash
# No install needed — uses Pi's built-in TTSR engine

# Check active rules
/ttsr-status

# Disable per-session
EM_TTSR=0 pi ...

# Explicitly set feature slug (normally auto-detected)
EM_SLUG=045-my-feature pi ...
```

#### em-designer

Bridges [`omp-designer`](https://github.com/travisdinh/omp-designer) v5 (fork of [LePro10/omp-designer](https://github.com/LePro10/omp-designer)) into `em-pi` for focused UI/UX engineering: anti-slop art direction, 5 conditional skills (`designer-master`, `design-md`, `expression`, `animate`, `review-skill`), plan-only approval gating, and post-turn layout / contrast / blank-band screenshot validation.

```bash
# Toggle designer mode for the current project
/designer

# Set persistent project aesthetic preferences
/designer-vibe editorial, warm paper palette, no dark theme

# Check loaded skills, validators, and MCP status
/designer-doctor

# Force per-session or disable loading
OMP_DESIGNER_MODE=1 omp ...
EM_DESIGNER=0 omp ...

# Delivery build check: runs `designer:build` if defined, skips builds that
# deploy/publish/migrate/push, or turn builds off entirely
OMP_DESIGNER_BUILD=0 omp ...
```

### Edit safety & tooling (optional packages)

#### pi-hashline-edit-pro

Every line comes back from `read` with a 3-char content hash (`ve7│function hello()`). `replace` targets ranges by those hashes — a stale anchor (context that drifted after a prior edit) fails loudly with `[E_STALE_ANCHOR]` instead of silently editing the wrong line. Especially valuable for deeply nested config files (Nix, Terraform, YAML).

```bash
pi install npm:pi-hashline-edit-pro -g
```

#### pi-lsp

Language-agnostic LSP diagnostics and source fixes. Configure servers by file extension in `.pi/lsp-config.json`. Useful for fast targeted feedback mid-edit without running the full project build.

```bash
pi install npm:@narumitw/pi-lsp -g

# Example: rust-analyzer for .rs files, nil/nixd for .nix files
# Configure via .pi/lsp-config.json in the project root
```

#### pi-web-spider

Structured web access — multi-provider search (7 search engines with automatic failover), direct URL fetch with `llms.txt` / GitHub / Wikipedia optimization, and robots.txt-respecting site crawling via `web_fetch` and `web_search`.

```bash
pi install npm:@danypops/pi-web-spider -g

# Usage in session:
# "Fetch https://example.com/docs/llms.txt and summarise the framework"
# "Search for the latest NixOS 25.05 release notes"
```

#### pi-behavior-control

Runs a verifier model after every assistant response, scanning for unverified claims (no file:line citations, hedge words, speculation). Flagged responses get a follow-up prompt asking the agent to fix them. Also enforces read-before-edit and post-edit review via per-turn system prompt injection.

```bash
pi install npm:pi-behavior-control -g

# Requires response-rules-reminder.md at project or home dir — see package docs
```

#### figlens

Offline Figma `.fig` design-to-code reader (`@runkids/figlens`). Extracts frame layout, text, variables, SVG/PNG assets, reference renders, an interactive loopback viewer, and human-reviewed `.figlens/component-mappings.md` bindings — no Figma app, login, or API quota required. Pairs cleanly with `em-designer` (`figlens` supplies ground-truth `.fig` inputs; `em-designer` validates UI output).

```bash
# OMP (installs extension, skill, and packaged MCP server globally)
omp plugin install @runkids/figlens

# Upstream Pi
pi install npm:@runkids/figlens -g
```

## Installation

### With an AI agent

Paste this to your agent:

```
Install em-pi for me by reading https://raw.githubusercontent.com/dinhanhtu/em-pi/main/llms.txt
```

The agent installs the package with `pi install`, checks it with `pi list`, and asks you which model provider to use. It is told never to write an API key into a file; set the key in your own environment.

### By hand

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

The `em-bedrock` extension auto-detects AWS credentials at startup and registers Bedrock as a Pi provider — no manual `models.json` editing needed.

```bash
# Set credentials (or configure ~/.aws/credentials + ~/.aws/config)
export AWS_ACCESS_KEY_ID=AKIA...
export AWS_SECRET_ACCESS_KEY=...
export AWS_REGION=us-east-1

# Start Pi — provider is registered automatically on first launch
pi --provider bedrock --model us.anthropic.claude-sonnet-4-6-20250731
```

Or use the slash command to manage it interactively:

```bash
/bedrock setup    # register provider (if not auto-detected)
/bedrock status   # show credentials, region, and all registered models
/bedrock reset    # remove the provider config to reconfigure
```

**Bundled models:** Claude Sonnet 4.6, Claude Haiku 4.5, Claude Opus 4.5, Amazon Nova Pro/Lite/Micro (all cross-region inference profiles).

**Via em orchestrate:**

```bash
AI_CLI_CMD=pi PI_PROVIDER=bedrock PI_MODEL=us.anthropic.claude-sonnet-4-6-20250731 em orchestrate 045-my-feature
```

> The extension writes a `bedrock` entry to `~/.pi/agent/models.json` with `compat.sigv4: true` so Pi signs requests with SigV4. Credentials are read from the standard AWS environment variables or `~/.aws/credentials` — the same chain as the AWS CLI.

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

## Mobile dashboard

`mobile/` is a phone-reachable control panel: it lists every tmux pane on
this machine, flags which ones are running `omp`, and lets you one-tap
trigger that pane's own `/collab` (omp's built-in encrypted session-share)
instead of alt-tabbing across panes to collect links by hand.

```bash
just mobile                          # http://127.0.0.1:4790
MOBILE_DASHBOARD_TOKEN=$(openssl rand -hex 24) just mobile   # gate it before exposing
```

Reach it from your phone via Tailscale Serve (private, tailnet-only) or
Cloudflare Tunnel (public URL) — see [mobile/README.md](mobile/README.md)
for both setups and the security tradeoffs.

## Multi-agent features (optional)

Install optional peer packages to unlock parallel, crew, and quality features:

```bash
# Parallel subagents (ws-autopilot-parallel)
pi install npm:pi-subagents -g

# Worktree isolation + cost accounting
pi install npm:@quintinshaw/pi-dynamic-workflows -g

# Crew-based pipeline (spec → implement → review in separate agents)
pi install npm:pi-crew -g

# Bitmap context compression — replaces LLM summarisation (em-snapcompact)
pi install npm:@oh-my-pi/snapcompact -g

# Persistent project memory across sessions (em-mnemopi)
pi install npm:@oh-my-pi/pi-mnemopi -g

# Hash-anchored edits — stale context = loud error, not silent wrong edit
pi install npm:pi-hashline-edit-pro -g

# LSP diagnostics and source fixes (language-agnostic, configure per project)
pi install npm:@narumitw/pi-lsp -g

# Web search, llms.txt fetching, and site crawling
pi install npm:@danypops/pi-web-spider -g

# Verifier model watching every turn — flags speculation, injects rules
pi install npm:pi-behavior-control -g

# Offline Figma .fig design-to-code reader + viewer + MCP
omp plugin install @runkids/figlens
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
- **Bedrock provider** ✅
  - `em-bedrock` extension — auto-registers provider on credential detection ✅
  - `/bedrock status|setup|reset` command ✅
  - Cross-region inference profile model list (Claude 4.x + Nova) ✅
- **omp quality features** ✅
  - `em-snapcompact` — bitmap context compression (zero API cost, from omp) ✅
  - `em-mnemopi` — persistent SQLite project memory across sessions ✅
  - `em-ttsr` — TTSR stream rules generated from `behaviors.json` at implement time ✅
  - `sdd-implement` retains per-task decisions in mnemopi memory ✅
  - `em-designer` — `omp-designer` v5 UI/UX anti-slop workflow, layout & screenshot QA ✅
- **edit safety & tooling** ✅
  - `pi-hashline-edit-pro` — hash-anchored edits, stale context = loud error ✅
  - `@narumitw/pi-lsp` — language-agnostic LSP diagnostics + source fixes ✅
  - `@danypops/pi-web-spider` — web search, llms.txt fetch, site crawling ✅
  - `pi-behavior-control` — verifier model watching every turn, speculation guard ✅
  - `@runkids/figlens` — offline Figma `.fig` extraction, viewer, component mappings ✅

- **Mobile dashboard** ✅
  - `mobile/server.ts` — tmux inventory + one-tap `/collab` launcher, Bun server ✅
  - Token-gated auth for Cloudflare Tunnel / LAN exposure ✅
  - `mobile/README.md` — Tailscale Serve and Cloudflare Tunnel setup ✅

## License

Personal, non-commercial use only. See [LICENSE](LICENSE). Dependencies keep their own licenses.
