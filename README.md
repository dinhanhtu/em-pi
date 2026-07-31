# @em-ai/pi-skills

> AI Workspace (em) SDD pipeline and workspace skills for [Pi](https://pi.dev/) coding agent.

Brings the full **Spec-Driven Development (SDD)** pipeline from [AI Workspace](https://github.com/travisdinh/ai-workspace) into Pi — so you get em's project intelligence (specs, plans, tasks, behavior tracking) through Pi's minimal, provider-agnostic interface.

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

## Integration map

```
Pi (agent harness)          em (SDLC layer)
────────────────            ───────────────
Multi-provider LLM    +     SDD pipeline skills
Session trees         +     specs/ artifacts
Real-time steering    +     task tracking
TUI interface         +     RAG context (em index)
```

## Roadmap

- **Option A (this)** — Pi extension package wrapping em's skills ✅
- **Option B** — em plugin using Pi's SDK as its agent backend
- **Option C** — unified `em-pi` product combining both layers

## License

MIT
